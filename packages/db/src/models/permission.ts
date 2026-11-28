import { Schema, model, type Model, type Types } from "mongoose";

export interface PermissionDoc {
  _id: Types.ObjectId;
  key: string;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

const PermissionSchema = new Schema<PermissionDoc>(
  {
    key: { type: String, required: true, unique: true, index: true },
    description: { type: String, default: "" },
  },
  { timestamps: true, versionKey: false }
);

export const Permission: Model<PermissionDoc> = model<PermissionDoc>(
  "Permission",
  PermissionSchema
);
