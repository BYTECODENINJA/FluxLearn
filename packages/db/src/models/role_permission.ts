import { Schema, model, type Model, type Types } from "mongoose";

export interface RolePermissionDoc {
  _id: Types.ObjectId;
  roleId: Types.ObjectId;
  permissionId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const RolePermissionSchema = new Schema<RolePermissionDoc>(
  {
    roleId: {
      type: Schema.Types.ObjectId,
      ref: "Role",
      required: true,
      index: true,
    },
    permissionId: {
      type: Schema.Types.ObjectId,
      ref: "Permission",
      required: true,
      index: true,
    },
  },
  { timestamps: true, versionKey: false }
);

RolePermissionSchema.index({ roleId: 1, permissionId: 1 }, { unique: true });

export const RolePermission: Model<RolePermissionDoc> =
  model<RolePermissionDoc>("RolePermission", RolePermissionSchema);
