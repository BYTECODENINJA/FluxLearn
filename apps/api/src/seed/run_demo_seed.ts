// Writes the Kenyan CBC demo dataset (./demo_school.ts) into MongoDB. Used by
// the `seed:demo` CLI (src/jobs/seed-demo.ts) and the seed integration test.
// It covers Greenfield International School in Nairobi plus the platform
// super-admin and other tenant schools.
//
// Like the other operator jobs (grant-role) this works across tenants, so it
// talks to the models directly; every tenant document carries its schoolId
// from the builder, and removal is limited to the demo schools and accounts.

import type { Model, Types } from "mongoose";
import {
  AcademicYear,
  AttendanceRecord,
  AuditLog,
  Class,
  Enrollment,
  Exam,
  FeeInvoice,
  FeePayment,
  FeeStructure,
  Grade,
  Notification,
  Parent,
  RefreshToken,
  Remark,
  Role,
  RolePermission,
  SalaryRecord,
  SalaryStructure,
  School,
  Section,
  SingleUseToken,
  Staff,
  StaffAttendance,
  Student,
  Subject,
  Teacher,
  User,
  UserRole,
  TimetableSlot,
  LeaveRequest,
  AdmissionApplication,
  LibraryBook,
  LibraryLoan,
  TransportRoute,
  TransportAssignment,
  HostelRoom,
  HostelAllocation,
} from "@fluxlearn/db";
import { hashPassword } from "../utils/argon.js";
import { buildOperationsData } from "./demo_operations.js";
import {
  seedPermissions,
  seedSuperAdminRole,
  seedTenantRoles,
  seedUserRole,
} from "../services/rbac/seed.js";
import { syncUserRoleKeys } from "../services/rbac/sync_role_key.js";
import { syncIdentity } from "../services/rbac/identity_store.js";
import { auditLogger } from "../services/audit.service.js";
import {
  DEMO_EMAIL_DOMAINS,
  buildDemoDataset,
  type DemoDataset,
  type DemoLogin,
} from "./demo_school.js";

export class DemoAlreadySeededError extends Error {
  constructor() {
    super(
      "Demo data is already in this database. Re-run with --reset to remove it and seed a fresh copy."
    );
  }
}

export interface DemoSeedOptions {
  /** Remove existing demo schools + accounts first. */
  reset: boolean;
  password: string;
  students: number;
  now?: Date;
  onProgress?: (message: string) => void;
}

export interface DemoSeedResult {
  schoolId: string;
  counts: Record<string, number>;
  logins: DemoLogin[];
  removed: { schools: number; users: number } | null;
}

const DEMO_EMAIL = new RegExp(
  `@(${DEMO_EMAIL_DOMAINS.map((d) => d.replace(/\./gu, "\\.")).join("|")})$`,
  "u"
);

// Tenant collections, in insert order (referenced documents first).
const TENANT_MODELS: Model<never>[] = [
  AcademicYear,
  Subject,
  Teacher,
  Class,
  Section,
  Student,
  Parent,
  Staff,
  Enrollment,
  AttendanceRecord,
  StaffAttendance,
  Exam,
  Grade,
  Remark,
  FeeStructure,
  FeeInvoice,
  FeePayment,
  SalaryStructure,
  SalaryRecord,
  TimetableSlot,
  LeaveRequest,
  AdmissionApplication,
  LibraryBook,
  LibraryLoan,
  TransportRoute,
  TransportAssignment,
  HostelRoom,
  HostelAllocation,
] as unknown as Model<never>[];

/**
 * Accounts on the reserved demo domains and the schools they own, if any are
 * present - the seeded ones and any built by hand on those domains (the
 * tutorial's Sunrise Academy). Soft-deleted ones count too: a rejected
 * school's owner is soft-deleted, and their school must still go.
 */
export async function findDemoData(): Promise<{
  userIds: Types.ObjectId[];
  schoolIds: Types.ObjectId[];
}> {
  const users = await User.find({
    email: DEMO_EMAIL,
    _includeDeleted: true,
  }).select("_id");
  const userIds = users.map((u) => u._id);
  const schools =
    userIds.length > 0
      ? await School.find({
          ownerUserId: { $in: userIds },
          _includeDeleted: true,
        }).select("_id")
      : [];
  return { userIds, schoolIds: schools.map((s) => s._id) };
}

// Removes the demo tenants (all their documents, roles, and memberships) and
// the demo accounts. Audit logs are append-only and are left in place.
// Accounts on other domains that belonged to a removed school only lose that
// membership; the account itself is never deleted.
async function removeDemoData(
  ids: { userIds: Types.ObjectId[]; schoolIds: Types.ObjectId[] },
  log: (m: string) => void
): Promise<void> {
  const { userIds, schoolIds } = ids;
  if (schoolIds.length > 0) {
    for (const model of TENANT_MODELS) {
      await model.deleteMany({ schoolId: { $in: schoolIds } } as never);
    }
    const roles = await Role.find({ schoolId: { $in: schoolIds } }).select(
      "_id"
    );
    await RolePermission.deleteMany({
      roleId: { $in: roles.map((r) => r._id) },
    });
    await Role.deleteMany({ schoolId: { $in: schoolIds } });
    await UserRole.deleteMany({ schoolId: { $in: schoolIds } });
    await Notification.deleteMany({ schoolId: { $in: schoolIds } });
    await School.deleteMany({ _id: { $in: schoolIds } });
  }
  if (userIds.length > 0) {
    await UserRole.deleteMany({ userId: { $in: userIds } });
    await Notification.deleteMany({ userId: { $in: userIds } });
    await RefreshToken.deleteMany({ userId: { $in: userIds } });
    await SingleUseToken.deleteMany({ userId: { $in: userIds } });
    await User.deleteMany({ _id: { $in: userIds } });
  }
  log(
    `Removed ${schoolIds.length} demo schools and ${userIds.length} demo accounts.`
  );
}

async function insertInChunks<T>(
  model: Model<never>,
  docs: T[],
  size = 2000
): Promise<void> {
  for (let i = 0; i < docs.length; i += size) {
    await model.insertMany(docs.slice(i, i + size) as never[], {
      ordered: true,
    });
  }
}

export async function runDemoSeed(
  options: DemoSeedOptions
): Promise<DemoSeedResult> {
  const log = options.onProgress ?? (() => undefined);
  if (!process.env.ENCRYPTION_MASTER_KEY) {
    throw new Error(
      "ENCRYPTION_MASTER_KEY is not set. Student, teacher, and parent phone numbers, birthdays and addresses are stored encrypted - add a key to test.env first (see docs/services/encryption.md)."
    );
  }

  await seedPermissions();
  await seedSuperAdminRole();
  await seedUserRole();

  const existing = await findDemoData();
  let removed: DemoSeedResult["removed"] = null;
  if (existing.userIds.length > 0 || existing.schoolIds.length > 0) {
    if (!options.reset) throw new DemoAlreadySeededError();
    await removeDemoData(existing, log);
    removed = {
      schools: existing.schoolIds.length,
      users: existing.userIds.length,
    };
  }

  // Make sure every unique index exists before the bulk insert (a fresh
  // database has none yet). createIndexes never drops existing indexes.
  const allModels: Model<never>[] = [
    ...TENANT_MODELS,
    User,
    School,
    Role,
    UserRole,
    Notification,
  ] as unknown as Model<never>[];
  await Promise.all(
    allModels.map((m) =>
      m.createIndexes().catch((err: unknown) => {
        // An existing database may hold an index with different options; the
        // data is still valid, so report it and carry on.
        log(
          `Index check skipped for ${m.modelName}: ${err instanceof Error ? err.message : String(err)}`
        );
      })
    )
  );

  log("Building the Kenyan CBC demo school...");
  const data = buildDemoDataset({
    now: options.now ?? new Date(),
    students: options.students,
  });

  log(`Creating ${data.users.length} sign-in accounts...`);
  // One argon2id hash shared by every demo account (they share a password).
  const passwordHash = await hashPassword(options.password);
  await User.insertMany(data.users.map((u) => ({ ...u, passwordHash })));
  await School.insertMany(data.schools);
  for (const schoolId of data.approvedSchoolIds)
    await seedTenantRoles(schoolId);
  await insertMemberships(data);
  for (const u of data.users) await syncUserRoleKeys(u._id);

  const ops = buildOperationsData(data);
  const order: [string, Model<never>, unknown[]][] = [
    [
      "academic years",
      AcademicYear as unknown as Model<never>,
      data.academicYears,
    ],
    ["subjects", Subject as unknown as Model<never>, data.subjects],
    ["teachers", Teacher as unknown as Model<never>, data.teachers],
    ["classes", Class as unknown as Model<never>, data.classes],
    ["sections", Section as unknown as Model<never>, data.sections],
    ["students", Student as unknown as Model<never>, data.students],
    ["parents", Parent as unknown as Model<never>, data.parents],
    ["staff", Staff as unknown as Model<never>, data.staff],
    ["enrollments", Enrollment as unknown as Model<never>, data.enrollments],
    [
      "attendance records",
      AttendanceRecord as unknown as Model<never>,
      data.attendance,
    ],
    [
      "staff attendance",
      StaffAttendance as unknown as Model<never>,
      data.staffAttendance,
    ],
    ["exams", Exam as unknown as Model<never>, data.exams],
    ["grades", Grade as unknown as Model<never>, data.grades],
    ["remarks", Remark as unknown as Model<never>, data.remarks],
    [
      "fee structures",
      FeeStructure as unknown as Model<never>,
      data.feeStructures,
    ],
    ["fee invoices", FeeInvoice as unknown as Model<never>, data.feeInvoices],
    ["fee payments", FeePayment as unknown as Model<never>, data.feePayments],
    [
      "salary structures",
      SalaryStructure as unknown as Model<never>,
      data.salaryStructures,
    ],
    [
      "salary records",
      SalaryRecord as unknown as Model<never>,
      data.salaryRecords,
    ],
    [
      "timetable periods",
      TimetableSlot as unknown as Model<never>,
      ops.timetableSlots,
    ],
    [
      "leave requests",
      LeaveRequest as unknown as Model<never>,
      ops.leaveRequests,
    ],
    [
      "admission applications",
      AdmissionApplication as unknown as Model<never>,
      ops.admissions,
    ],
    ["library books", LibraryBook as unknown as Model<never>, ops.libraryBooks],
    ["library loans", LibraryLoan as unknown as Model<never>, ops.libraryLoans],
    [
      "transport routes",
      TransportRoute as unknown as Model<never>,
      ops.transportRoutes,
    ],
    [
      "transport riders",
      TransportAssignment as unknown as Model<never>,
      ops.transportAssignments,
    ],
    ["hostel rooms", HostelRoom as unknown as Model<never>, ops.hostelRooms],
    [
      "hostel boarders",
      HostelAllocation as unknown as Model<never>,
      ops.hostelAllocations,
    ],
    [
      "notifications",
      Notification as unknown as Model<never>,
      data.notifications,
    ],
    ["audit log entries", AuditLog as unknown as Model<never>, data.auditLogs],
  ];
  const counts: Record<string, number> = {
    "sign-in accounts": data.users.length,
    schools: data.schools.length,
  };
  for (const [label, model, docs] of order) {
    log(`Inserting ${docs.length} ${label}...`);
    await insertInChunks(model, docs);
    counts[label] = docs.length;
  }

  // Mirror the accounts to Neon when DATABASE_URL is set (best-effort, like
  // signup - login itself only reads MongoDB).
  if (process.env.DATABASE_URL) {
    log("Mirroring accounts to the identity database...");
    for (const u of data.users) {
      await syncIdentity({
        mongoUserId: u._id.toString(),
        email: u.email,
        emailVerifiedAt: u.emailVerifiedAt,
        passwordHash,
        firstName: u.firstName,
        lastName: u.lastName,
        avatarUrl: null,
      });
    }
  }

  await auditLogger.log({
    schoolId: null,
    actorId: null,
    actorRoleAtTime: "system",
    action: "seed.demo",
    resource: "school",
    resourceId: data.mainSchoolId,
    after: { counts, reset: Boolean(removed) },
  });

  return {
    schoolId: data.mainSchoolId.toString(),
    counts,
    logins: data.logins,
    removed,
  };
}

async function insertMemberships(data: DemoDataset): Promise<void> {
  const platformRoles = await Role.find({ schoolId: null });
  const tenantRoles = await Role.find({
    schoolId: { $in: data.approvedSchoolIds },
  });
  const roleId = (
    key: string,
    schoolId: Types.ObjectId | null
  ): Types.ObjectId => {
    const role = schoolId
      ? tenantRoles.find((r) => r.key === key && r.schoolId?.equals(schoolId))
      : platformRoles.find((r) => r.key === key);
    if (!role) {
      throw new Error(
        `Role ${key} missing for ${schoolId?.toString() ?? "platform"}`
      );
    }
    return role._id;
  };
  await UserRole.insertMany(
    data.memberships.map((m) => ({
      userId: m.userId,
      roleId: roleId(m.role, m.schoolId),
      schoolId: m.schoolId,
    }))
  );
}
