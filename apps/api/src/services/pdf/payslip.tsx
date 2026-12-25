import * as React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import { tokens } from "@fluxlearn/ui/pdf_tokens";
import {
  formatCurrency,
  formatDate,
  monthName,
  paymentMethodLabel,
  type Locale,
} from "../../utils/format.js";

const styles = StyleSheet.create({
  page: {
    padding: 32,
    fontSize: 11,
    color: tokens.foreground,
    backgroundColor: tokens.background,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  schoolName: { fontSize: 18, fontWeight: 700, color: tokens.brand },
  title: {
    fontSize: 13,
    fontWeight: 600,
    marginTop: 6,
    color: tokens.foreground,
  },
  metaLabel: {
    color: tokens.muted,
    fontSize: 9,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  twoCol: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 24,
    marginTop: 12,
  },
  col: { flex: 1 },
  componentsHeader: {
    fontSize: 10,
    fontWeight: 600,
    marginTop: 12,
    marginBottom: 4,
  },
  row: {
    flexDirection: "row",
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: tokens.border,
  },
  cellName: { flex: 1, fontSize: 10 },
  cellAmount: { width: 90, fontSize: 10, textAlign: "right" },
  totalsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
    paddingVertical: 4,
  },
  net: { fontWeight: 700, color: tokens.brand, fontSize: 12 },
  footer: {
    marginTop: 28,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: tokens.border,
    fontSize: 8,
    color: tokens.muted,
    textAlign: "center",
  },
});

export interface PayslipData {
  payslipNumber: string;
  year: number;
  month: number;
  status: string;
  paidAt: Date | null;
  paymentMethod: string | null;
  paymentReference: string;
  baseAmount: number;
  earnings: number;
  deductions: number;
  netAmount: number;
  components: { name: string; amount: number; kind: "earning" | "deduction" }[];
  school: { name: string; address: string };
  person: {
    firstName: string;
    lastName: string;
    employeeId: string;
    designation: string;
  };
  locale?: Locale;
}

export function PayslipPdf({ data }: { data: PayslipData }) {
  const earnings = data.components.filter((c) => c.kind === "earning");
  const deductions = data.components.filter((c) => c.kind === "deduction");

  return (
    <Document title={`Payslip ${data.payslipNumber}`} author="fluxlearn">
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.schoolName}>{data.school.name}</Text>
            <Text style={{ fontSize: 9, color: tokens.muted }}>
              {data.school.address}
            </Text>
          </View>
          <View>
            <Text style={styles.metaLabel}>Payslip</Text>
            <Text style={{ fontSize: 13, fontWeight: 600 }}>
              {data.payslipNumber}
            </Text>
            <Text style={{ fontSize: 9, color: tokens.muted }}>
              {monthName(data.month, data.locale)} {data.year}
            </Text>
          </View>
        </View>

        <Text style={styles.title}>
          {data.person.firstName} {data.person.lastName} ·{" "}
          {data.person.employeeId}
          {data.person.designation ? ` · ${data.person.designation}` : ""}
        </Text>
        <Text style={{ fontSize: 9, color: tokens.muted, marginTop: 4 }}>
          Status: {data.status}
          {data.paidAt ? ` · paid ${formatDate(data.paidAt, data.locale)}` : ""}
        </Text>

        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Text style={styles.componentsHeader}>Earnings</Text>
            <View style={styles.row}>
              <Text style={styles.cellName}>Base salary</Text>
              <Text style={styles.cellAmount}>
                {formatCurrency(data.baseAmount, data.locale)}
              </Text>
            </View>
            {earnings.map((c, i) => (
              <View key={i} style={styles.row}>
                <Text style={styles.cellName}>{c.name}</Text>
                <Text style={styles.cellAmount}>
                  {formatCurrency(c.amount, data.locale)}
                </Text>
              </View>
            ))}
            <View style={styles.totalsRow}>
              <Text>Gross earnings</Text>
              <Text>
                {formatCurrency(data.baseAmount + data.earnings, data.locale)}
              </Text>
            </View>
          </View>
          <View style={styles.col}>
            <Text style={styles.componentsHeader}>Deductions</Text>
            {deductions.length === 0 ? (
              <Text
                style={{ fontSize: 9, color: tokens.muted, paddingVertical: 4 }}
              >
                None
              </Text>
            ) : (
              deductions.map((c, i) => (
                <View key={i} style={styles.row}>
                  <Text style={styles.cellName}>{c.name}</Text>
                  <Text style={styles.cellAmount}>
                    {formatCurrency(c.amount, data.locale)}
                  </Text>
                </View>
              ))
            )}
            <View style={styles.totalsRow}>
              <Text>Total deductions</Text>
              <Text>{formatCurrency(data.deductions, data.locale)}</Text>
            </View>
          </View>
        </View>

        <View style={[styles.totalsRow, { marginTop: 24 }]}>
          <Text style={styles.net}>Net pay</Text>
          <Text style={styles.net}>
            {formatCurrency(data.netAmount, data.locale)}
          </Text>
        </View>

        {data.paymentMethod ? (
          <Text style={{ fontSize: 9, color: tokens.muted, marginTop: 8 }}>
            Payment method: {paymentMethodLabel(data.paymentMethod)}
            {data.paymentReference ? ` · ${data.paymentReference}` : ""}
          </Text>
        ) : null}

        <Text style={styles.footer}>
          Generated by fluxlearn · https://fluxlearn.com
        </Text>
      </Page>
    </Document>
  );
}
