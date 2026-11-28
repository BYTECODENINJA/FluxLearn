import { Schema, model, type Model, type Types } from "mongoose";

export interface UserRoleDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  roleId: Types.ObjectId;
  schoolId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserRoleSchema = new Schema<UserRoleDoc>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    roleId: {
      type: Schema.Types.ObjectId,
      ref: "Role",
      required: true,
      index: true,
    },
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      default: null,
      index: true,
    },
  },
  { timestamps: true, versionKey: false }
);

// A user can hold a given role once per school (or once as a platform role).
UserRoleSchema.index({ userId: 1, roleId: 1, schoolId: 1 }, { unique: true });

// Auto-sync the denormalized User.roleKeys cache whenever a membership is
// created or removed. This keeps every existing call site (register,
// googleSignIn, approve, grant/revoke, CLI jobs) working without each having
// to remember to call syncUserRoleKeys. Reads can then trust User.roleKeys.
//
// Imports happen lazily inside the hook to avoid a circular import at module
// load time (User imports Role indirectly; this file is also imported by both).
async function rebuildRoleKeysFor(userId: Types.ObjectId): Promise<void> {
  const [{ User }, { Role }] = await Promise.all([
    import("./user.js"),
    import("./role.js"),
  ]);
  const memberships = await UserRole.find({ userId });
  if (memberships.length === 0) {
    await User.updateOne({ _id: userId }, { $set: { roleKeys: [] } });
    return;
  }
  const roleIds = memberships.map((m) => m.roleId);
  const roles = await Role.find({ _id: { $in: roleIds } }).select("key");
  const keyById = new Map(roles.map((r) => [r._id.toString(), r.key]));
  const roleKeys = memberships
    .map((m) => ({
      key: keyById.get(m.roleId.toString()) ?? "",
      schoolId: m.schoolId,
    }))
    .filter((r) => r.key.length > 0);
  await User.updateOne({ _id: userId }, { $set: { roleKeys } });
}

UserRoleSchema.post("save", async function (doc) {
  await rebuildRoleKeysFor(doc.userId);
});

UserRoleSchema.post(
  "deleteOne",
  { document: false, query: true },
  async function () {
    const filter = this.getFilter() as { userId?: Types.ObjectId };
    if (filter.userId) await rebuildRoleKeysFor(filter.userId);
  }
);

UserRoleSchema.post(
  "deleteMany",
  { document: false, query: true },
  async function () {
    // Bulk delete (rare - used in admin-transfer). Re-sync any user whose row
    // matched. Trade off: an extra fetch, but correctness > one query saved.
    const filter = this.getFilter() as { userId?: Types.ObjectId };
    if (filter.userId) await rebuildRoleKeysFor(filter.userId);
  }
);

UserRoleSchema.post(
  "updateOne",
  { document: false, query: true },
  async function () {
    const filter = this.getFilter() as { userId?: Types.ObjectId };
    if (filter.userId) await rebuildRoleKeysFor(filter.userId);
  }
);

UserRoleSchema.post(
  "findOneAndDelete",
  async function (doc: UserRoleDoc | null) {
    if (doc) await rebuildRoleKeysFor(doc.userId);
  }
);

export const UserRole: Model<UserRoleDoc> = model<UserRoleDoc>(
  "UserRole",
  UserRoleSchema
);
