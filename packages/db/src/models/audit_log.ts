import { Schema, model, type Model, type Types } from "mongoose";

// append-only audit log.

export interface AuditLogDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId | null;
  actorId: Types.ObjectId | null;
  actorRoleAtTime: string;
  action: string;
  resource: string;
  resourceId: Types.ObjectId | null;
  before: unknown;
  after: unknown;
  metadata: {
    ip?: string | null;
    userAgent?: string | null;
    requestId?: string | null;
    [key: string]: unknown;
  };
  createdAt: Date;
}

const AuditLogSchema = new Schema<AuditLogDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      default: null,
      index: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    actorRoleAtTime: { type: String, default: "" },
    action: { type: String, required: true, index: true },
    resource: { type: String, required: true },
    resourceId: { type: Schema.Types.ObjectId, default: null },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

AuditLogSchema.index({ schoolId: 1, createdAt: -1 });
AuditLogSchema.index({ actorId: 1, createdAt: -1 });

// Make this collection append-only: block updates and deletes at the model level.
AuditLogSchema.pre(
  ["updateOne", "updateMany", "findOneAndUpdate"],
  function () {
    throw new Error("audit_logs is append-only");
  }
);
AuditLogSchema.pre(
  ["deleteOne", "deleteMany", "findOneAndDelete"],
  function () {
    throw new Error("audit_logs is append-only");
  }
);

export const AuditLog: Model<AuditLogDoc> = model<AuditLogDoc>(
  "AuditLog",
  AuditLogSchema
);
