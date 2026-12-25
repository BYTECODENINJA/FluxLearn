// Admissions pipeline: application -> review -> interview -> offer ->
// enrolled. Enrolling creates the Student, a Parent record for the guardian,
// and an active Enrollment in the chosen section - all in this school.
//   GET    /admissions?status=&q=
//   GET    /admissions/summary
//   GET    /admissions/:id
//   POST   /admissions
//   PATCH  /admissions/:id
//   POST   /admissions/:id/status
//   POST   /admissions/:id/enroll
//   DELETE /admissions/:id

import { randomBytes } from "node:crypto";
import { Router, type Request } from "express";
import { Types } from "mongoose";
import {
  AcademicYear,
  AdmissionApplication,
  Class,
  Enrollment,
  Parent,
  Section,
  Student,
  decryptIfPresent,
} from "@fluxlearn/db";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  ADMISSION_STATUSES,
  admissionStatusSchema,
  createAdmissionSchema,
  enrollAdmissionSchema,
  listAdmissionsQuery,
  updateAdmissionSchema,
  type AdmissionStatusInput,
  type CreateAdmissionInput,
  type EnrollAdmissionInput,
  type UpdateAdmissionInput,
} from "@fluxlearn/validation/operations";
import { requireAuth } from "../../middleware/auth.js";
import {
  requirePermission,
  requireTenant,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { withTenant } from "../../repositories/with_tenant.js";
import { assertSeatAvailable } from "../people/_seats.js";
import { piiDateInput } from "../people/_pil.js";
import { auditLogger } from "../../services/audit.service.js";
import type { TenantContext } from "../../types/context.js";
import { AppError, ok } from "../../utils/envelope.js";
import { paramId } from "../../utils/params.js";
import { searchPattern } from "../../utils/regex.js";
import { audit, pageMeta, reqMeta } from "./_shared.js";

export const admissionsRouter: Router = Router();
admissionsRouter.use(requireAuth, requireTenant, generalRateLimit);

type AppDoc = NonNullable<
  Awaited<ReturnType<typeof AdmissionApplication.findOne>>
>;

async function classNames(ctx: TenantContext, rows: AppDoc[]) {
  if (rows.length === 0) return new Map<string, string>();
  const classes = await withTenant(Class, ctx)
    .find({ _id: { $in: rows.map((r) => r.desiredClassId) } })
    .select("name");
  return new Map(classes.map((c) => [c._id.toString(), c.name]));
}

function listShape(r: AppDoc, className: Map<string, string>) {
  return {
    ...r.toJSON(),
    desiredClassName: className.get(r.desiredClassId.toString()) ?? null,
  };
}

function detailShape(r: AppDoc, className: Map<string, string>) {
  return {
    ...listShape(r, className),
    // AdmissionApplication.toJSON deliberately strips PII. Re-add it only
    // at this detail boundary, decrypted for the edit form.
    dateOfBirth: decryptIfPresent(r.dateOfBirth),
    address: decryptIfPresent(r.address),
    guardianPhone: decryptIfPresent(r.guardianPhone),
  };
}

async function shapedDetail(ctx: TenantContext, doc: AppDoc) {
  return detailShape(doc, await classNames(ctx, [doc]));
}

async function load(req: Request): Promise<AppDoc> {
  const doc = await withTenant(AdmissionApplication, req.ctx!).findById(
    paramId(req).toString()
  );
  if (!doc) throw new AppError("NOT_FOUND", "Application not found.", 404);
  return doc;
}

function assertOpen(doc: AppDoc) {
  if (doc.status === "enrolled") {
    throw new AppError("CONFLICT", "This applicant is already enrolled.", 409);
  }
}

async function assertYearAndClass(
  ctx: TenantContext,
  yearId: string,
  classId: string
) {
  const [year, cls] = await Promise.all([
    withTenant(AcademicYear, ctx).findById(yearId),
    withTenant(Class, ctx).findById(classId),
  ]);
  if (!year) throw new AppError("NOT_FOUND", "Academic year not found.", 404);
  if (!cls) throw new AppError("NOT_FOUND", "Class not found.", 404);
  if (!cls.academicYearId.equals(year._id)) {
    throw new AppError(
      "VALIDATION_ERROR",
      "That class belongs to a different academic year.",
      400
    );
  }
}

async function nextApplicationNumber(ctx: TenantContext): Promise<string> {
  const year = new Date().getUTCFullYear();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = randomBytes(3).toString("hex").toUpperCase();
    const applicationNumber = `APP-${year}-${suffix}`;
    const taken = await withTenant(AdmissionApplication, ctx).findOne({
      applicationNumber,
    });
    if (!taken) return applicationNumber;
  }
  throw new AppError(
    "CONFLICT",
    "Could not allocate an application number. Please try again.",
    409
  );
}

admissionsRouter.get(
  "/",
  requirePermission("admission:read"),
  validate({ query: listAdmissionsQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, status, q } = req.query as unknown as {
        page: number;
        pageSize: number;
        status?: string;
        q?: string;
      };
      const filter: Record<string, unknown> = {};
      if (status) filter.status = status;
      if (q) {
        const rx = searchPattern(q);
        filter.$or = [
          { firstName: rx },
          { lastName: rx },
          { applicationNumber: rx },
          { guardianLastName: rx },
        ];
      }
      const repo = withTenant(AdmissionApplication, ctx);
      const [rows, total] = await Promise.all([
        repo
          .find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize),
        repo.countDocuments(filter),
      ]);
      const names = await classNames(ctx, rows);
      res.json(
        ok(
          rows.map((r) => listShape(r, names)),
          pageMeta(page, pageSize, total)
        )
      );
    } catch (err) {
      next(err);
    }
  }
);

admissionsRouter.get(
  "/summary",
  requirePermission("admission:read"),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const repo = withTenant(AdmissionApplication, ctx);
      const entries = await Promise.all(
        ADMISSION_STATUSES.map(async (status) => {
          const count = await repo.countDocuments({ status });
          return [status, count] as const;
        })
      );
      res.json(ok(Object.fromEntries(entries)));
    } catch (err) {
      next(err);
    }
  }
);

admissionsRouter.get(
  "/:id",
  requirePermission("admission:read"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const doc = await load(req);
      res.json(ok(await shapedDetail(ctx, doc)));
    } catch (err) {
      next(err);
    }
  }
);

admissionsRouter.post(
  "/",
  requirePermission("admission:manage"),
  validate({ body: createAdmissionSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as CreateAdmissionInput;
      await assertYearAndClass(ctx, body.academicYearId, body.desiredClassId);
      const applicationNumber = await nextApplicationNumber(ctx);
      const created = await withTenant(AdmissionApplication, ctx).create({
        applicationNumber,
        academicYearId: new Types.ObjectId(body.academicYearId),
        desiredClassId: new Types.ObjectId(body.desiredClassId),
        firstName: body.firstName,
        lastName: body.lastName,
        gender: body.gender,
        dateOfBirth: piiDateInput(body.dateOfBirth ?? null) as never,
        address: (body.address ?? null) as never,
        previousSchool: body.previousSchool,
        guardianFirstName: body.guardianFirstName,
        guardianLastName: body.guardianLastName,
        guardianRelation: body.guardianRelation,
        guardianEmail: body.guardianEmail,
        guardianPhone: (body.guardianPhone ?? null) as never,
        notes: body.notes,
        status: "submitted",
        interviewAt: null,
        decisionNote: "",
        studentId: null,
      });
      await auditLogger.log(
        {
          ...audit(req),
          action: "admission.create",
          resource: "admission_application",
          resourceId: created._id,
          after: {
            applicationNumber: created.applicationNumber,
            academicYearId: created.academicYearId,
            desiredClassId: created.desiredClassId,
            status: created.status,
          },
        },
        reqMeta(req)
      );
      res.status(201).json(ok(await shapedDetail(ctx, created)));
    } catch (err) {
      next(err);
    }
  }
);

admissionsRouter.patch(
  "/:id",
  requirePermission("admission:manage"),
  validate({ params: objectIdParam, body: updateAdmissionSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const before = await load(req);
      assertOpen(before);
      const body = req.body as UpdateAdmissionInput;

      if (
        body.academicYearId !== undefined ||
        body.desiredClassId !== undefined
      ) {
        await assertYearAndClass(
          ctx,
          body.academicYearId ?? before.academicYearId.toString(),
          body.desiredClassId ?? before.desiredClassId.toString()
        );
      }

      const update: Record<string, unknown> = { ...body };
      if ("dateOfBirth" in body) {
        update.dateOfBirth = piiDateInput(body.dateOfBirth ?? null);
      }
      await withTenant(AdmissionApplication, ctx).updateOne(
        { _id: before._id },
        { $set: update }
      );
      const after = await withTenant(AdmissionApplication, ctx).findById(
        before._id.toString()
      );
      if (!after)
        throw new AppError("NOT_FOUND", "Application not found.", 404);
      await auditLogger.log(
        {
          ...audit(req),
          action: "admission.update",
          resource: "admission_application",
          resourceId: before._id,
          before: {
            status: before.status,
            desiredClassId: before.desiredClassId,
          },
          after: {
            status: after.status,
            desiredClassId: after.desiredClassId,
          },
        },
        reqMeta(req)
      );
      res.json(ok(await shapedDetail(ctx, after)));
    } catch (err) {
      next(err);
    }
  }
);

admissionsRouter.post(
  "/:id/status",
  requirePermission("admission:manage"),
  validate({ params: objectIdParam, body: admissionStatusSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const before = await load(req);
      assertOpen(before);
      const body = req.body as AdmissionStatusInput;
      const update: Record<string, unknown> = { status: body.status };
      if (body.interviewAt !== undefined) update.interviewAt = body.interviewAt;
      if (body.note !== undefined) update.decisionNote = body.note;
      await withTenant(AdmissionApplication, ctx).updateOne(
        { _id: before._id },
        { $set: update }
      );
      const after = await withTenant(AdmissionApplication, ctx).findById(
        before._id.toString()
      );
      if (!after)
        throw new AppError("NOT_FOUND", "Application not found.", 404);
      await auditLogger.log(
        {
          ...audit(req),
          action: "admission.status",
          resource: "admission_application",
          resourceId: before._id,
          before: { status: before.status, interviewAt: before.interviewAt },
          after: { status: after.status, interviewAt: after.interviewAt },
        },
        reqMeta(req)
      );
      res.json(ok(await shapedDetail(ctx, after)));
    } catch (err) {
      next(err);
    }
  }
);

admissionsRouter.post(
  "/:id/enroll",
  requirePermission("admission:manage", "student:create"),
  validate({ params: objectIdParam, body: enrollAdmissionSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const app = await load(req);
      assertOpen(app);
      if (app.status === "rejected" || app.status === "withdrawn") {
        throw new AppError(
          "CONFLICT",
          `This application was ${app.status} and cannot be enrolled.`,
          409
        );
      }
      const body = req.body as EnrollAdmissionInput;
      await assertYearAndClass(
        ctx,
        app.academicYearId.toString(),
        app.desiredClassId.toString()
      );
      const section = await withTenant(Section, ctx).findById(body.sectionId);
      if (!section) throw new AppError("NOT_FOUND", "Section not found.", 404);
      if (!section.classId.equals(app.desiredClassId)) {
        throw new AppError(
          "VALIDATION_ERROR",
          "That section does not belong to the application's class.",
          400
        );
      }
      await assertSeatAvailable(ctx, section);

      const duplicate = await withTenant(Student, ctx).findOne({
        admissionNumber: body.admissionNumber,
      });
      if (duplicate) {
        throw new AppError(
          "CONFLICT",
          "Another record already uses this admission number.",
          409
        );
      }

      const dateOfBirthRaw = decryptIfPresent(app.dateOfBirth);
      const dob = dateOfBirthRaw ? new Date(dateOfBirthRaw) : null;
      const dateOfBirth =
        dob && !Number.isNaN(dob.getTime()) ? piiDateInput(dob) : null;
      const address = decryptIfPresent(app.address);
      const guardianPhone = decryptIfPresent(app.guardianPhone);

      const parent = await withTenant(Parent, ctx).create({
        firstName: app.guardianFirstName,
        lastName: app.guardianLastName,
        relation: app.guardianRelation,
        phone: guardianPhone as never,
        address: address as never,
        childIds: [],
      });
      const student = await withTenant(Student, ctx).create({
        admissionNumber: body.admissionNumber,
        firstName: app.firstName,
        lastName: app.lastName,
        gender: app.gender,
        dateOfBirth: dateOfBirth as never,
        address: address as never,
        parentIds: [parent._id],
      });
      await withTenant(Parent, ctx).updateOne(
        { _id: parent._id },
        { $set: { childIds: [student._id] } }
      );
      const enrollment = await withTenant(Enrollment, ctx).create({
        studentId: student._id,
        academicYearId: app.academicYearId,
        sectionId: section._id,
        rollNumber: body.rollNumber ?? null,
        status: "active",
        enrolledAt: new Date(),
      });
      await withTenant(AdmissionApplication, ctx).updateOne(
        { _id: app._id },
        { $set: { status: "enrolled", studentId: student._id } }
      );
      const updated = await withTenant(AdmissionApplication, ctx).findById(
        app._id.toString()
      );
      await auditLogger.log(
        {
          ...audit(req),
          action: "admission.enroll",
          resource: "admission_application",
          resourceId: app._id,
          before: { status: app.status },
          after: {
            status: "enrolled",
            studentId: student._id,
            parentId: parent._id,
            enrollmentId: enrollment._id,
            sectionId: section._id,
          },
        },
        reqMeta(req)
      );
      res.status(201).json(
        ok({
          application: updated ? await shapedDetail(ctx, updated) : null,
          studentId: student._id.toString(),
          parentId: parent._id.toString(),
          enrollmentId: enrollment._id.toString(),
          student: student.toJSON(),
          enrollment: enrollment.toJSON(),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

admissionsRouter.delete(
  "/:id",
  requirePermission("admission:manage"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const before = await load(req);
      assertOpen(before);
      await withTenant(AdmissionApplication, ctx).softDelete({
        _id: before._id,
      });
      await auditLogger.log(
        {
          ...audit(req),
          action: "admission.delete",
          resource: "admission_application",
          resourceId: before._id,
          before: {
            applicationNumber: before.applicationNumber,
            status: before.status,
          },
        },
        reqMeta(req)
      );
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  }
);
