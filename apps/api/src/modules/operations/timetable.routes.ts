// Weekly timetable per section.
//   GET    /timetable?sectionId=   one section's week (staff)
//   GET    /timetable/mine         the signed-in teacher's week
//   GET    /timetable/student/:id  a student's week (self, parent, staff)
//   PUT    /timetable/slots        create or replace one period
//   DELETE /timetable/slots/:id

import { Router } from "express";
import { Types } from "mongoose";
import { Class, Section, Subject, Teacher, TimetableSlot } from "@fluxlearn/db";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  timetableQuery,
  upsertTimetableSlotSchema,
  type UpsertTimetableSlotInput,
} from "@fluxlearn/validation/operations";
import { requireAuth } from "../../middleware/auth.js";
import {
  requireAnyPermission,
  requirePermission,
  requireTenant,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import {
  resolveMemberLinks,
  studentAccess,
} from "../../services/scopes/student_access.js";
import type { TenantContext } from "../../types/context.js";
import { AppError, ok } from "../../utils/envelope.js";
import { paramId } from "../../utils/params.js";
import { currentEnrollments } from "../academics/_enrich.js";
import { audit, reqMeta } from "./_shared.js";

export const timetableRouter: Router = Router();
timetableRouter.use(requireAuth, requireTenant, generalRateLimit);

type SlotDoc = NonNullable<Awaited<ReturnType<typeof TimetableSlot.findOne>>>;

async function shapeSlots(ctx: TenantContext, slots: SlotDoc[]) {
  const ids = (key: "subjectId" | "teacherId" | "sectionId") =>
    [...new Set(slots.map((s) => s[key]?.toString()).filter(Boolean))].map(
      (i) => new Types.ObjectId(i)
    );
  const [subjects, teachers, sections] = await Promise.all([
    withTenant(Subject, ctx)
      .find({ _id: { $in: ids("subjectId") } })
      .select("name code"),
    withTenant(Teacher, ctx)
      .find({ _id: { $in: ids("teacherId") } })
      .select("firstName lastName"),
    withTenant(Section, ctx)
      .find({ _id: { $in: ids("sectionId") } })
      .select("name classId"),
  ]);
  const classes = await withTenant(Class, ctx)
    .find({ _id: { $in: sections.map((s) => s.classId) } })
    .select("name");
  const subject = new Map(subjects.map((s) => [s._id.toString(), s]));
  const teacher = new Map(teachers.map((t) => [t._id.toString(), t]));
  const className = new Map(classes.map((c) => [c._id.toString(), c.name]));
  const sectionLabel = new Map(
    sections.map((s) => [
      s._id.toString(),
      `${className.get(s.classId.toString()) ?? "Class"} · ${s.name}`,
    ])
  );

  return slots
    .map((s) => {
      const sub = s.subjectId ? subject.get(s.subjectId.toString()) : undefined;
      const t = s.teacherId ? teacher.get(s.teacherId.toString()) : undefined;
      return {
        _id: s._id.toString(),
        sectionId: s.sectionId.toString(),
        section: sectionLabel.get(s.sectionId.toString()) ?? null,
        dayOfWeek: s.dayOfWeek,
        period: s.period,
        startTime: s.startTime,
        endTime: s.endTime,
        subject: sub
          ? { _id: sub._id.toString(), name: sub.name, code: sub.code }
          : null,
        teacher: t
          ? { _id: t._id.toString(), name: `${t.firstName} ${t.lastName}` }
          : null,
        room: s.room,
      };
    })
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.period - b.period);
}

timetableRouter.get(
  "/",
  requireAnyPermission("timetable:manage", "timetable:read"),
  requirePermission("section:read"),
  validate({ query: timetableQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const sectionId = new Types.ObjectId(String(req.query.sectionId));
      const section = await withTenant(Section, ctx).findById(
        sectionId.toString()
      );
      if (!section) throw new AppError("NOT_FOUND", "Section not found.", 404);
      const slots = await withTenant(TimetableSlot, ctx).find({ sectionId });
      res.json(
        ok({
          sectionId: sectionId.toString(),
          slots: await shapeSlots(ctx, slots),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

timetableRouter.get(
  "/mine",
  requirePermission("timetable:read"),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const links = await resolveMemberLinks(ctx);
      const slots = links.teacherId
        ? await withTenant(TimetableSlot, ctx).find({
            teacherId: links.teacherId,
          })
        : [];
      res.json(
        ok({
          linked: Boolean(links.teacherId),
          slots: await shapeSlots(ctx, slots),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

timetableRouter.get(
  "/student/:id",
  requirePermission("timetable:read"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const access = await studentAccess(ctx, id);
      if (!access.profile)
        throw new AppError("NOT_FOUND", "Student not found.", 404);
      const placement =
        (await currentEnrollments(ctx, [id])).get(id.toString()) ?? null;
      const slots = placement
        ? await withTenant(TimetableSlot, ctx).find({
            sectionId: new Types.ObjectId(placement.sectionId),
          })
        : [];
      res.json(ok({ placement, slots: await shapeSlots(ctx, slots) }));
    } catch (err) {
      next(err);
    }
  }
);

timetableRouter.put(
  "/slots",
  requirePermission("timetable:manage"),
  validate({ body: upsertTimetableSlotSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as UpsertTimetableSlotInput;
      const section = await withTenant(Section, ctx).findById(body.sectionId);
      if (!section) throw new AppError("NOT_FOUND", "Section not found.", 404);
      const cls = await withTenant(Class, ctx).findById(
        section.classId.toString()
      );
      if (!cls) throw new AppError("NOT_FOUND", "Class not found.", 404);
      const subjectId = body.subjectId
        ? new Types.ObjectId(body.subjectId)
        : null;
      const teacherId = body.teacherId
        ? new Types.ObjectId(body.teacherId)
        : null;
      if (
        subjectId &&
        !(await withTenant(Subject, ctx).findById(subjectId.toString()))
      ) {
        throw new AppError("NOT_FOUND", "Subject not found.", 404);
      }
      if (
        teacherId &&
        !(await withTenant(Teacher, ctx).findById(teacherId.toString()))
      ) {
        throw new AppError("NOT_FOUND", "Teacher not found.", 404);
      }
      // A teacher can't teach two sections in the same period.
      if (teacherId) {
        const clash = await withTenant(TimetableSlot, ctx).findOne({
          teacherId,
          academicYearId: cls.academicYearId,
          dayOfWeek: body.dayOfWeek,
          period: body.period,
          sectionId: { $ne: section._id },
        });
        if (clash) {
          const [shaped] = await shapeSlots(ctx, [clash]);
          throw new AppError(
            "CONFLICT",
            `That teacher already teaches ${shaped?.section ?? "another section"} in this period.`,
            409
          );
        }
      }
      const where = {
        sectionId: section._id,
        dayOfWeek: body.dayOfWeek,
        period: body.period,
      };
      const before = await withTenant(TimetableSlot, ctx).findOne(where);
      const values = {
        academicYearId: cls.academicYearId,
        startTime: body.startTime,
        endTime: body.endTime,
        subjectId,
        teacherId,
        room: body.room,
      };
      let saved: SlotDoc;
      if (before) {
        await withTenant(TimetableSlot, ctx).updateOne(
          { _id: before._id },
          { $set: values }
        );
        saved = (await withTenant(TimetableSlot, ctx).findById(
          before._id.toString()
        ))!;
      } else {
        saved = await withTenant(TimetableSlot, ctx).create({
          ...where,
          ...values,
        });
      }
      await auditLogger.log(
        {
          ...audit(req),
          action: before ? "timetable.update" : "timetable.create",
          resource: "timetable_slot",
          resourceId: saved._id,
          before: before?.toObject() ?? null,
          after: saved.toObject(),
        },
        reqMeta(req)
      );
      const [shaped] = await shapeSlots(ctx, [saved]);
      res.status(before ? 200 : 201).json(ok(shaped));
    } catch (err) {
      next(err);
    }
  }
);

timetableRouter.delete(
  "/slots/:id",
  requirePermission("timetable:manage"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(TimetableSlot, ctx).findById(
        id.toString()
      );
      if (!before) throw new AppError("NOT_FOUND", "Period not found.", 404);
      await withTenant(TimetableSlot, ctx).softDelete({ _id: id });
      await auditLogger.log(
        {
          ...audit(req),
          action: "timetable.delete",
          resource: "timetable_slot",
          resourceId: id,
          before: before.toObject(),
        },
        reqMeta(req)
      );
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  }
);
