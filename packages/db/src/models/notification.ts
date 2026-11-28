import { Schema, model, type Model, type Types } from "mongoose";

export type NotificationType =
  | "school.signup"
  | "school.approved"
  | "school.rejected"
  | "school.suspended"
  | "admin_transfer.requested"
  | "admin_transfer.completed"
  // A school-wide notice sent with notification:send:tenant.
  | "announcement"
  | "system";

export interface NotificationDoc {
  _id: Types.ObjectId;
  // For platform notifications schoolId is null.
  schoolId: Types.ObjectId | null;
  userId: Types.ObjectId | null;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<NotificationDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      default: null,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    type: {
      type: String,
      enum: [
        "school.signup",
        "school.approved",
        "school.rejected",
        "school.suspended",
        "admin_transfer.requested",
        "admin_transfer.completed",
        "announcement",
        "system",
      ],
      required: true,
    },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    link: { type: String, default: null },
    readAt: { type: Date, default: null, index: true },
  },
  { timestamps: true, versionKey: false }
);

export const Notification: Model<NotificationDoc> = model<NotificationDoc>(
  "Notification",
  NotificationSchema
);
