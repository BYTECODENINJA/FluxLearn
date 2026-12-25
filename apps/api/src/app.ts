import express, { type Application } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import compression from "compression";
import { pinoHttp } from "pino-http";
import { type ServerEnv } from "@fluxlearn/config/server";

import { logger } from "./utils/logger.js";
import { requestId } from "./middleware/request_id.js";
import { errorHandler } from "./middleware/error_handler.js";
import { notFound } from "./middleware/not_found.js";
import { generalRateLimit } from "./middleware/rate_limit.js";
import { authRouter } from "./modules/auth/oauth.router.js";
import { academicYearsRouter } from "./modules/academics/academic_years.routes.js";
import { subjectsRouter } from "./modules/academics/subjects.routes.js";
import { classesRouter } from "./modules/academics/classes.routes.js";
import { sectionsRouter } from "./modules/academics/sections.routes.js";

import { healthRouter } from "./modules/health/health.route.js";
import { schoolsRouter } from "./modules/schools/schools.router.js";
import { schoolProfileRouter } from "./modules/schools/school_profile.routes.js";
import { platformRouter } from "./modules/platform/platform.routes.js";
import { adminTransferRouter } from "./modules/admin_transfer/admin_transfer.routes.js";
import { teachersRouter } from "./modules/people/teachers.routes.js";
import { studentsRouter } from "./modules/people/students.routes.js";
import { parentsRouter } from "./modules/people/parents.routes.js";
import { staffRouter } from "./modules/people/staff.routes.js";
import { enrollmentsRouter } from "./modules/people/enrollment.routes.js";
import {
  auditLogsRouter,
  platformAuditLogsRouter,
} from "./modules/audit_logs/audit_logs.routes.js";
import { examsRouter } from "./modules/gradebook/exams.routes.js";
import { gradesRouter } from "./modules/gradebook/grades.routes.js";
import { remarksRouter } from "./modules/gradebook/remarks.routes.js";
import { notificationsRouter } from "./modules/notifications/notifications.routes.js";
import { attendanceRouter } from "./modules/attendance/attendance.routes.js";
import { staffAttendanceRouter } from "./modules/attendance/staff_attendance.routes.js";
import { feeStructuresRouter } from "./modules/fees/fee_structures.routes.js";
import { feeInvoicesRouter } from "./modules/fees/fee_invoices.routes.js";
import {
  feePaymentsRouter,
  paymentWebhooksRouter,
} from "./modules/fees/fee_payments.routes.js";
import { feePaymentChannelsRouter } from "./modules/fees/fee_payment_channels.routes.js";
import { salaryStructuresRouter } from "./modules/payroll/salary_structures.routes.js";
import { salaryRecordsRouter } from "./modules/payroll/salary_records.routes.js";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes.js";
import { reportsRouter } from "./modules/reports/reports.routes.js";
import { meRouter } from "./modules/me/me.routes.js";
import { membersRouter } from "./modules/members/members.routes.js";
import { studentRecordsRouter } from "./modules/student_records/student_records.routes.js";
import { timetableRouter } from "./modules/operations/timetable.routes.js";
import { leaveRouter } from "./modules/operations/leave.routes.js";
import { admissionsRouter } from "./modules/operations/admisions.routes.js";
import { libraryRouter } from "./modules/operations/library.routes.js";
import { transportRouter } from "./modules/operations/transport.routes.js";
import { hostelRouter } from "./modules/operations/hostel.routes.js";

export function buildApp(env: ServerEnv): Application {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(helmet());

  // CORS - cross-origin in dev (web localhost:3000, api localhost:8000) and
  // same-origin in prod (web rewrites /api/* to INTERNAL_API_URL on the same
  // host). Explicit allowed/exposed headers so the
  // x-csrf-token double-submit and x-request-id round-trip cleanly.
  const allowedOrigins = env.CORS_ORIGIN.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin: (origin, callback) => {
        // Same-origin requests (no Origin header) and tools like curl are allowed.
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        return callback(new Error(`CORS: origin ${origin} is not allowed`));
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: [
        "Accept",
        "Authorization",
        "Content-Type",
        "Origin",
        "X-Requested-With",
        "x-csrf-token",
        "x-request-id",
      ],
      exposedHeaders: ["x-request-id"],
      optionsSuccessStatus: 204,
      maxAge: 86_400,
    })
  );

  app.use(compression());
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));
  app.use(cookieParser());

  app.use(requestId());
  app.use(
    pinoHttp({
      logger,
      customLogLevel: (_req, res, err) => {
        if (err ?? res.statusCode >= 500) return "error";
        if (res.statusCode >= 400) return "warn";
        return "info";
      },
    })
  );

  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/health", healthRouter);
  app.use("/api/v1/schools", schoolsRouter);
  app.use("/api/v1/schools/current", schoolProfileRouter);
  app.use("/api/v1/audit-logs", auditLogsRouter);
  app.use("/api/v1/notifications", notificationsRouter);
  app.use("/api/v1/admin-transfer", adminTransferRouter);
  app.use("/api/v1/platform/audit-logs", platformAuditLogsRouter);
  app.use("/api/v1/platform", platformRouter);
  app.use("/api/v1/academic-years", academicYearsRouter);
  app.use("/api/v1/subjects", subjectsRouter);
  app.use("/api/v1/classes", classesRouter);
  app.use("/api/v1/sections", sectionsRouter);
  app.use("/api/v1/teachers", teachersRouter);
  app.use("/api/v1/students", studentsRouter);
  app.use("/api/v1/parents", parentsRouter);
  app.use("/api/v1/staff", staffRouter);
  app.use("/api/v1/enrollments", enrollmentsRouter);
  app.use("/api/v1/attendance", attendanceRouter);
  app.use("/api/v1/attendance/staff", staffAttendanceRouter);
  app.use("/api/v1/exams", examsRouter);
  app.use("/api/v1/grades", gradesRouter);
  app.use("/api/v1/remarks", remarksRouter);
  app.use("/api/v1/fee-structures", feeStructuresRouter);
  app.use("/api/v1/finance/fee-structures", feeStructuresRouter);
  app.use("/api/v1/fee-invoices", feeInvoicesRouter);
  app.use("/api/v1/fee-payments", feePaymentsRouter);
  app.use("/api/v1/fee-payment-channels", feePaymentChannelsRouter);
  // Provider callbacks authenticate via a per-channel secret URL token, not
  // a user session, so they are mounted outside requireAuth / CSRF checks.
  app.use("/api/v1/payment-webhooks", paymentWebhooksRouter);
  app.use("/api/v1/salary-structures", salaryStructuresRouter);
  app.use("/api/v1/salary-records", salaryRecordsRouter);
  app.use("/api/v1/dashboard", dashboardRouter);
  app.use("/api/v1/reports", reportsRouter);
  app.use("/api/v1/notifications", notificationsRouter);
  app.use("/api/v1/me", meRouter);
  app.use("/api/v1/members", membersRouter);
  app.use("/api/v1/student-records", studentRecordsRouter);
  app.use("/api/v1/daily/timetable", timetableRouter);
  app.use("/api/v1/daily/leave", leaveRouter);
  app.use("/api/v1/admissions", admissionsRouter);
  app.use("/api/v1/library", libraryRouter);
  app.use("/api/v1/transport", transportRouter);
  app.use("/api/v1/hostel", hostelRouter);
  app.use("/api/v1/attendance", attendanceRouter);

  // Phase 5 - reports, notifications, audit log, dashboard.
  // modules.

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
