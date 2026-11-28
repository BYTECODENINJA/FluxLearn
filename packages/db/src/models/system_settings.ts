import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields } from "../base.js";

// Platform-wide settings. One document per category - keyed by `category`
// (branding, locale, email_templates, feature_flags). Stored as freeform
// `value` so each category's Zod schema is the source of truth for its
// shape on the API side.

export type SystemSettingCategory =
  "branding" | "locale" | "email_templates" | "feature_flags";

export interface SystemSettingDoc {
  _id: Types.ObjectId;
  category: SystemSettingCategory;
  value: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const SystemSettingSchema = new Schema<SystemSettingDoc>(
  {
    category: {
      type: String,
      enum: ["branding", "locale", "email_templates", "feature_flags"],
      required: true,
      unique: true,
      index: true,
    },
    value: { type: Schema.Types.Mixed, default: {} },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);

export const SystemSetting: Model<SystemSettingDoc> = model<SystemSettingDoc>(
  "SystemSetting",
  SystemSettingSchema
);
