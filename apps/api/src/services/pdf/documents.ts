// Builds the finance PDFs from stored records. Routes decide WHO may download
// (admin scope or own scope) and audit the read; this module only renders.
// All lookups are tenant-scoped through withTenant.

import * as React from "react";
import { FeeInvoice, School, Staff, Student, Teacher } from "@fluxlearn/db";
import type { FeePayment, SalaryRecord } from "@fluxlearn/db";
import { withTenant } from "../../repositories/with_tenant.js";
import type { TenantContext } from "../../types/context.js";
import { AppError } from "../../utils/envelope.js";
import { renderPdfToBuffer } from "./render.js";
import { FeeReceiptPdf, type FeeReceiptData } from "./fee_reciept.js";
import { PayslipPdf, type PayslipData } from "./payslip.js";

type PaymentDoc = NonNullable<Awaited<ReturnType<typeof FeePayment.findOne>>>;
type SalaryDoc = NonNullable<Awaited<ReturnType<typeof SalaryRecord.findOne>>>;

export interface RenderedPdf {
  buffer: Buffer;
  filename: string;
}

export async function renderFeeReceipt(
  ctx: TenantContext,
  payment: PaymentDoc
): Promise<RenderedPdf> {
  const [invoice, student, school] = await Promise.all([
    withTenant(FeeInvoice, ctx).findById(payment.invoiceId.toString()),
    withTenant(Student, ctx).findById(payment.studentId.toString()),
    School.findById(ctx.schoolId),
  ]);
  if (!invoice || !student || !school) {
    throw new AppError("NOT_FOUND", "Receipt context not found.", 404);
  }

  const data: FeeReceiptData = {
    receiptNumber: payment.receiptNumber,
    receivedAt: payment.receivedAt,
    method: payment.method,
    reference: payment.reference,
    amountPaid: payment.amount,
    school: { name: school.name, address: school.address },
    student: {
      admissionNumber: student.admissionNumber,
      firstName: student.firstName,
      lastName: student.lastName,
    },
    invoice: {
      invoiceNumber: invoice.invoiceNumber,
      periodKey: invoice.periodKey,
      lines: invoice.lines,
      totalAmount: invoice.totalAmount,
      amountPaid: invoice.amountPaid,
      amountWaived: invoice.amountWaived,
      remaining:
        invoice.totalAmount - invoice.amountPaid - invoice.amountWaived,
    },
    locale: { locale: school.locale, currency: school.currency },
  };

  const buffer = await renderPdfToBuffer(
    React.createElement(FeeReceiptPdf, { data })
  );
  return { buffer, filename: `${payment.receiptNumber}.pdf` };
}

export async function renderPayslip(
  ctx: TenantContext,
  record: SalaryDoc
): Promise<RenderedPdf> {
  const [school, teacher, staff] = await Promise.all([
    School.findById(ctx.schoolId),
    record.teacherId
      ? withTenant(Teacher, ctx).findById(record.teacherId.toString())
      : null,
    record.staffId
      ? withTenant(Staff, ctx).findById(record.staffId.toString())
      : null,
  ]);
  if (!school) throw new AppError("NOT_FOUND", "School not found.", 404);

  const person = teacher
    ? {
        firstName: teacher.firstName,
        lastName: teacher.lastName,
        employeeId: teacher.employeeId,
        designation: teacher.qualification,
      }
    : staff
      ? {
          firstName: staff.firstName,
          lastName: staff.lastName,
          employeeId: staff.employeeId,
          designation: staff.designation,
        }
      : null;
  if (!person) throw new AppError("NOT_FOUND", "Recipient missing.", 404);

  const data: PayslipData = {
    payslipNumber: record.payslipNumber,
    year: record.year,
    month: record.month,
    status: record.status,
    paidAt: record.paidAt,
    paymentMethod: record.paymentMethod,
    paymentReference: record.paymentReference,
    baseAmount: record.baseAmount,
    earnings: record.earnings,
    deductions: record.deductions,
    netAmount: record.netAmount,
    components: record.components,
    school: { name: school.name, address: school.address },
    person,
    locale: { locale: school.locale, currency: school.currency },
  };
  const buffer = await renderPdfToBuffer(
    React.createElement(PayslipPdf, { data })
  );
  return { buffer, filename: `${record.payslipNumber}.pdf` };
}
