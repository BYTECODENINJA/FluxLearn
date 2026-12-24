import { z } from "zod";
import { objectId, paginationQuery, patchSchema } from "./common.js";

const salaryComponent = z
  .object({
    name: z.string().trim().min(1).max(80),
    amount: z.coerce.number().nonnegative(),
    kind: z.enum(["earning", "deduction"]),
  })
  .strict();

export const createSalaryStructureSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    baseAmount: z.coerce.number().nonnegative(),
    components: z.array(salaryComponent).default([]),
    description: z.string().trim().max(500).optional().default(""),
  })
  .strict();
export type CreateSalaryStructureInput = z.infer<
  typeof createSalaryStructureSchema
>;

export const updateSalaryStructureSchema = patchSchema(
  createSalaryStructureSchema
);
export type UpdateSalaryStructureInput = z.infer<
  typeof updateSalaryStructureSchema
>;

export const listSalaryStructuresQuery = paginationQuery;

export const generatePayrollSchema = z
  .object({
    year: z.coerce.number().int().min(2000).max(3000),
    month: z.coerce.number().int().min(1).max(12),
    structureId: objectId,
    teacherIds: z.array(objectId).optional(),
    staffIds: z.array(objectId).optional(),
  })
  .strict()
  .refine((v) => Boolean(v.teacherIds?.length) || Boolean(v.staffIds?.length), {
    message: "Provide at least one of teacherIds or staffIds",
  });
export type GeneratePayrollInput = z.infer<typeof generatePayrollSchema>;

export const listSalaryRecordsQuery = paginationQuery.extend({
  year: z.coerce.number().int().optional(),
  month: z.coerce.number().int().optional(),
  status: z.enum(["pending", "paid", "cancelled"]).optional(),
  teacherId: objectId.optional(),
  staffId: objectId.optional(),
});

export const paySalarySchema = z
  .object({
    paidAt: z.coerce.date().optional(),
    method: z.enum(["cash", "bank_transfer", "online", "cheque", "other"]),
    reference: z.string().trim().max(120).optional().default(""),
    notes: z.string().trim().max(500).optional().default(""),
  })
  .strict();
export type PaySalaryInput = z.infer<typeof paySalarySchema>;
