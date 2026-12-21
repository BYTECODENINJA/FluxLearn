import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";
import {
  encryptedPathOptions,
  applyEncryptedUpdates,
} from "./encrypted_field.js";
import type { EncryptedField } from "../crypto.js";

export interface ParentDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  userId: Types.ObjectId | null;
  firstName: string;
  lastName: string;
  relation: "father" | "mother" | "guardian" | "other";
  occupation: string;
  phone: EncryptedField | null;
  address: EncryptedField | null;
  childIds: Types.ObjectId[]; // mirror of Student.parentIds
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const ParentSchema = new Schema<ParentDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    relation: {
      type: String,
      enum: ["father", "mother", "guardian", "other"],
      default: "guardian",
    },
    occupation: { type: String, default: "" },
    phone: encryptedPathOptions(),
    address: encryptedPathOptions(),
    childIds: [{ type: Schema.Types.ObjectId, ref: "Student" }],
    ...baseSchemaFields(),
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        const r = ret as Record<string, unknown>;
        delete r.phone;
        delete r.address;
        return ret;
      },
    },
  }
);

applySoftDelete(ParentSchema);
applyEncryptedUpdates(ParentSchema);

export const Parent: Model<ParentDoc> = model<ParentDoc>(
  "Parent",
  ParentSchema
);
