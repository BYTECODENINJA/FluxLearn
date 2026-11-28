import { Schema, model, type Model, type Types } from "mongoose";

export interface RoleDoc {
  _id: Types.ObjectId;
  key: string;
  name: string;
  description: string;
  isSystem: boolean;
  // Tenant-level roles: scoped to a school. Platform roles (super_admin): null.
  schoolId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const RoleSchema = new Schema<RoleDoc>(
  {
    key: { type: String, required: true, index: true },
    name: { type: String, required: true },
    description: { type: String, default: "" },
    isSystem: { type: Boolean, default: true },
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      default: null,
      index: true,
    },
  },
  { timestamps: true, versionKey: false }
);

// Unique per (schoolId|null, key) so each tenant has one of each system role.
RoleSchema.index({ schoolId: 1, key: 1 }, { unique: true });

export const Role: Model<RoleDoc> = model<RoleDoc>("Role", RoleSchema);
