import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";

// Library catalogue and loans. Copies available =
// copies - loans not yet returned (computed, never stored).
export interface LibraryBookDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  title: string;
  author: string;
  isbn: string;
  category: string;
  shelf: string;
  copies: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const LibraryBookSchema = new Schema<LibraryBookDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    author: { type: String, default: "", trim: true },
    isbn: { type: String, default: "", trim: true },
    category: { type: String, default: "", trim: true },
    shelf: { type: String, default: "", trim: true },
    copies: { type: Number, required: true, min: 0, default: 1 },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);
LibraryBookSchema.index({ schoolId: 1, title: 1 });
applySoftDelete(LibraryBookSchema);

export const LibraryBook: Model<LibraryBookDoc> = model<LibraryBookDoc>(
  "LibraryBook",
  LibraryBookSchema
);

export type BorrowerType = "student" | "teacher" | "staff";

export interface LibraryLoanDoc {
  _id: Types.ObjectId;
  schoolId: Types.ObjectId;
  bookId: Types.ObjectId;
  borrowerType: BorrowerType;
  studentId: Types.ObjectId | null;
  teacherId: Types.ObjectId | null;
  staffId: Types.ObjectId | null;
  issuedAt: Date;
  dueAt: Date;
  returnedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const LibraryLoanSchema = new Schema<LibraryLoanDoc>(
  {
    schoolId: {
      type: Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },
    bookId: {
      type: Schema.Types.ObjectId,
      ref: "LibraryBook",
      required: true,
      index: true,
    },
    borrowerType: {
      type: String,
      enum: ["student", "teacher", "staff"],
      required: true,
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "Student",
      default: null,
      index: true,
    },
    teacherId: {
      type: Schema.Types.ObjectId,
      ref: "Teacher",
      default: null,
      index: true,
    },
    staffId: {
      type: Schema.Types.ObjectId,
      ref: "Staff",
      default: null,
      index: true,
    },
    issuedAt: { type: Date, required: true },
    dueAt: { type: Date, required: true, index: true },
    returnedAt: { type: Date, default: null, index: true },
    ...baseSchemaFields(),
  },
  { timestamps: true, versionKey: false }
);
applySoftDelete(LibraryLoanSchema);

export const LibraryLoan: Model<LibraryLoanDoc> = model<LibraryLoanDoc>(
  "LibraryLoan",
  LibraryLoanSchema
);
