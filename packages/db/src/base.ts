import { Schema, type Types } from "mongoose";

// Shared base fields for every fluxlearn document.
// `schoolId` is added explicitly on tenant-scoped models – not here – so
// platform-level collections (users, audit_logs) can omit it.

export interface BaseDoc {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

export function baseSchemaFields() {
  return {
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    deletedAt: { type: Date, default: null, index: true },
  } as const;
}

// Soft-delete filter: default queries hide `deletedAt != null`.
// Mongoose 9 pre-middleware no longer takes a `next` callback – functions
// just return; throw to abort.
export function applySoftDelete<TSchema extends Schema>(schema: TSchema): void {
  const hooks = [
    "find",
    "findOne",
    "countDocuments",
    "updateOne",
    "updateMany",
  ] as const;
  for (const hook of hooks) {
    schema.pre(hook, function () {
      const query = this as { getFilter: () => Record<string, unknown> };
      const filter = query.getFilter();
      if (!("deletedAt" in filter) && !("_includeDeleted" in filter)) {
        Object.assign(filter, { deletedAt: null });
      } else if ("_includeDeleted" in filter) {
        delete (filter as Record<string, unknown>)._includeDeleted;
      }
    });
  }
}
