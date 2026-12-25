// Library: catalogue, loans, returns.
//   GET  /library/books?q=        catalogue with copies available
//   POST /library/books           PATCH/DELETE /library/books/:id
//   GET  /library/loans?status=   every loan (library:manage)
//   GET  /library/loans/mine      the signed-in member's loans
//   POST /library/loans           issue a copy
//   POST /library/loans/:id/return

import { Router } from "express";
import type { Types } from "mongoose";
import {
  LibraryBook,
  LibraryLoan,
  Staff,
  Student,
  Teacher,
} from "@fluxlearn/db";
import { objectIdParam } from "@fluxlearn/validation/admin";
import {
  createBookSchema,
  issueLoanSchema,
  listBooksQuery,
  listLoansQuery,
  updateBookSchema,
  type CreateBookInput,
  type IssueLoanInput,
} from "@fluxlearn/validation/operations";
import { requireAuth } from "../../middleware/auth.js";
import {
  requirePermission,
  requireTenant,
} from "../../middleware/permission.js";
import { generalRateLimit } from "../../middleware/rate_limit.js";
import { validate } from "../../middleware/validate.js";
import { withTenant } from "../../repositories/with_tenant.js";
import { auditLogger } from "../../services/audit.service.js";
import { resolveMemberLinks } from "../../services/scopes/student_access.js";
import type { TenantContext } from "../../types/context.js";
import { AppError, ok } from "../../utils/envelope.js";
import { paramId } from "../../utils/params.js";
import { searchPattern } from "../../utils/regex.js";
import { audit, pageMeta, personNames, reqMeta } from "./_shared.js";

export const libraryRouter: Router = Router();
libraryRouter.use(requireAuth, requireTenant, generalRateLimit);

async function onLoan(ctx: TenantContext, bookIds: Types.ObjectId[]) {
  const rows = await LibraryLoan.aggregate<{ _id: Types.ObjectId; n: number }>([
    {
      $match: {
        schoolId: ctx.schoolId,
        deletedAt: null,
        returnedAt: null,
        bookId: { $in: bookIds },
      },
    },
    { $group: { _id: "$bookId", n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id.toString(), r.n]));
}

type LoanDoc = NonNullable<Awaited<ReturnType<typeof LibraryLoan.findOne>>>;

async function shapeLoans(ctx: TenantContext, loans: LoanDoc[]) {
  const [books, students, teachers, staff] = await Promise.all([
    withTenant(LibraryBook, ctx)
      .find({ _id: { $in: loans.map((l) => l.bookId) } })
      .select("title author"),
    personNames(
      ctx,
      "student",
      loans.map((l) => l.studentId)
    ),
    personNames(
      ctx,
      "teacher",
      loans.map((l) => l.teacherId)
    ),
    personNames(
      ctx,
      "staff",
      loans.map((l) => l.staffId)
    ),
  ]);
  const book = new Map(books.map((b) => [b._id.toString(), b]));
  const now = new Date();
  return loans.map((l) => {
    const b = book.get(l.bookId.toString());
    return {
      _id: l._id.toString(),
      bookId: l.bookId.toString(),
      title: b?.title ?? "Removed book",
      author: b?.author ?? "",
      borrowerType: l.borrowerType,
      borrower:
        (l.studentId && students.get(l.studentId.toString())) ||
        (l.teacherId && teachers.get(l.teacherId.toString())) ||
        (l.staffId && staff.get(l.staffId.toString())) ||
        "Unknown",
      issuedAt: l.issuedAt.toISOString(),
      dueAt: l.dueAt.toISOString(),
      returnedAt: l.returnedAt?.toISOString() ?? null,
      overdue: !l.returnedAt && l.dueAt < now,
    };
  });
}

libraryRouter.get(
  "/books",
  requirePermission("library:read"),
  validate({ query: listBooksQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, q } = req.query as unknown as {
        page: number;
        pageSize: number;
        q?: string;
      };
      const filter: Record<string, unknown> = {};
      if (q) {
        const rx = searchPattern(q);
        filter.$or = [
          { title: rx },
          { author: rx },
          { isbn: rx },
          { category: rx },
        ];
      }
      const repo = withTenant(LibraryBook, ctx);
      const [rows, total] = await Promise.all([
        repo
          .find(filter)
          .sort({ title: 1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize),
        repo.countDocuments(filter),
      ]);
      const out = await onLoan(
        ctx,
        rows.map((r) => r._id)
      );
      res.json(
        ok(
          rows.map((r) => ({
            ...r.toJSON(),
            onLoan: out.get(r._id.toString()) ?? 0,
            available: Math.max(0, r.copies - (out.get(r._id.toString()) ?? 0)),
          })),
          pageMeta(page, pageSize, total)
        )
      );
    } catch (err) {
      next(err);
    }
  }
);

libraryRouter.post(
  "/books",
  requirePermission("library:manage"),
  validate({ body: createBookSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const created = await withTenant(LibraryBook, ctx).create(
        req.body as CreateBookInput
      );
      await auditLogger.log(
        {
          ...audit(req),
          action: "library.book.create",
          resource: "library_book",
          resourceId: created._id,
          after: created.toObject(),
        },
        reqMeta(req)
      );
      res.status(201).json(ok(created.toJSON()));
    } catch (err) {
      next(err);
    }
  }
);

libraryRouter.patch(
  "/books/:id",
  requirePermission("library:manage"),
  validate({ params: objectIdParam, body: updateBookSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(LibraryBook, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Book not found.", 404);
      const body = req.body as Partial<CreateBookInput>;
      if (body.copies !== undefined) {
        const out = (await onLoan(ctx, [id])).get(id.toString()) ?? 0;
        if (body.copies < out) {
          throw new AppError(
            "CONFLICT",
            `${out} copies are on loan; copies can't go below that.`,
            409
          );
        }
      }
      await withTenant(LibraryBook, ctx).updateOne({ _id: id }, { $set: body });
      const after = await withTenant(LibraryBook, ctx).findById(id.toString());
      await auditLogger.log(
        {
          ...audit(req),
          action: "library.book.update",
          resource: "library_book",
          resourceId: id,
          before: before.toObject(),
          after: after?.toObject(),
        },
        reqMeta(req)
      );
      res.json(ok(after?.toJSON()));
    } catch (err) {
      next(err);
    }
  }
);

libraryRouter.delete(
  "/books/:id",
  requirePermission("library:manage"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const before = await withTenant(LibraryBook, ctx).findById(id.toString());
      if (!before) throw new AppError("NOT_FOUND", "Book not found.", 404);
      if (((await onLoan(ctx, [id])).get(id.toString()) ?? 0) > 0) {
        throw new AppError(
          "CONFLICT",
          "Copies of this book are still on loan.",
          409
        );
      }
      await withTenant(LibraryBook, ctx).softDelete({ _id: id });
      await auditLogger.log(
        {
          ...audit(req),
          action: "library.book.delete",
          resource: "library_book",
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

libraryRouter.get(
  "/loans",
  requirePermission("library:manage"),
  validate({ query: listLoansQuery }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const { page, pageSize, status } = req.query as unknown as {
        page: number;
        pageSize: number;
        status?: "out" | "overdue" | "returned";
      };
      const filter: Record<string, unknown> = {};
      if (status === "out") filter.returnedAt = null;
      if (status === "overdue")
        Object.assign(filter, { returnedAt: null, dueAt: { $lt: new Date() } });
      if (status === "returned") filter.returnedAt = { $ne: null };
      const repo = withTenant(LibraryLoan, ctx);
      const [rows, total] = await Promise.all([
        repo
          .find(filter)
          .sort({ returnedAt: 1, dueAt: 1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize),
        repo.countDocuments(filter),
      ]);
      res.json(
        ok(await shapeLoans(ctx, rows), pageMeta(page, pageSize, total))
      );
    } catch (err) {
      next(err);
    }
  }
);

libraryRouter.get(
  "/loans/mine",
  requirePermission("library:read"),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const links = await resolveMemberLinks(ctx);
      const or = [
        links.studentId && { studentId: links.studentId },
        links.teacherId && { teacherId: links.teacherId },
        links.staffId && { staffId: links.staffId },
      ].filter(Boolean) as Record<string, unknown>[];
      const rows =
        or.length > 0
          ? await withTenant(LibraryLoan, ctx)
              .find({ $or: or })
              .sort({ issuedAt: -1 })
              .limit(100)
          : [];
      res.json(ok(await shapeLoans(ctx, rows)));
    } catch (err) {
      next(err);
    }
  }
);

libraryRouter.post(
  "/loans",
  requirePermission("library:manage"),
  validate({ body: issueLoanSchema }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const body = req.body as IssueLoanInput;
      const book = await withTenant(LibraryBook, ctx).findById(body.bookId);
      if (!book) throw new AppError("NOT_FOUND", "Book not found.", 404);
      const out = (await onLoan(ctx, [book._id])).get(book._id.toString()) ?? 0;
      if (out >= book.copies) {
        throw new AppError(
          "CONFLICT",
          "No copies of this book are available.",
          409
        );
      }
      const model =
        body.borrowerType === "student"
          ? Student
          : body.borrowerType === "teacher"
            ? Teacher
            : Staff;
      const borrower = await withTenant(model as typeof Student, ctx).findById(
        body.borrowerId
      );
      if (!borrower)
        throw new AppError("NOT_FOUND", "Borrower not found.", 404);
      const created = await withTenant(LibraryLoan, ctx).create({
        bookId: book._id,
        borrowerType: body.borrowerType,
        studentId: body.borrowerType === "student" ? borrower._id : null,
        teacherId: body.borrowerType === "teacher" ? borrower._id : null,
        staffId: body.borrowerType === "staff" ? borrower._id : null,
        issuedAt: new Date(),
        dueAt: body.dueAt,
        returnedAt: null,
      });
      await auditLogger.log(
        {
          ...audit(req),
          action: "library.loan.issue",
          resource: "library_loan",
          resourceId: created._id,
          after: {
            bookId: body.bookId,
            borrowerType: body.borrowerType,
            borrowerId: body.borrowerId,
          },
        },
        reqMeta(req)
      );
      const [shaped] = await shapeLoans(ctx, [created]);
      res.status(201).json(ok(shaped));
    } catch (err) {
      next(err);
    }
  }
);

libraryRouter.post(
  "/loans/:id/return",
  requirePermission("library:manage"),
  validate({ params: objectIdParam }),
  async (req, res, next) => {
    try {
      const ctx = req.ctx!;
      const id = paramId(req);
      const loan = await withTenant(LibraryLoan, ctx).findById(id.toString());
      if (!loan) throw new AppError("NOT_FOUND", "Loan not found.", 404);
      if (loan.returnedAt) {
        throw new AppError("CONFLICT", "This copy was already returned.", 409);
      }
      await withTenant(LibraryLoan, ctx).updateOne(
        { _id: id },
        { $set: { returnedAt: new Date() } }
      );
      await auditLogger.log(
        {
          ...audit(req),
          action: "library.loan.return",
          resource: "library_loan",
          resourceId: id,
        },
        reqMeta(req)
      );
      res.json(ok({ returned: true }));
    } catch (err) {
      next(err);
    }
  }
);
