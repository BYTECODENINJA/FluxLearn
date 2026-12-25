// React-PDF requires JSX with components whose types come from the library;
// disabling unsafe-* in this single file keeps the renderer ergonomics
// readable while strict tsc still runs against the calling code.

import * as React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import { tokens } from "@fluxlearn/ui/pdf_tokens";
import {
  formatCurrency,
  formatDate,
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
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  metaLabel: {
    color: tokens.muted,
    fontSize: 9,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  table: { marginTop: 12, borderTopWidth: 1, borderTopColor: tokens.border },
  row: {
    flexDirection: "row",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: tokens.border,
  },
  cellName: { flex: 1, fontSize: 10 },
  cellAmount: { width: 100, fontSize: 10, textAlign: "right" },
  totalsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 10,
    paddingVertical: 4,
  },
  paid: { fontWeight: 700, color: tokens.success },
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

export interface FeeReceiptData {
  receiptNumber: string;
  receivedAt: Date;
  method: string;
  reference: string;
  amountPaid: number;
  school: { name: string; address: string };
  student: { admissionNumber: string; firstName: string; lastName: string };
  invoice: {
    invoiceNumber: string;
    periodKey: string;
    lines: { name: string; amount: number }[];
    totalAmount: number;
    amountPaid: number;
    amountWaived: number;
    remaining: number;
  };
  locale?: Locale;
}

export function FeeReceiptPdf({ data }: { data: FeeReceiptData }) {
  return (
    <Document title={`Fee receipt ${data.receiptNumber}`} author="fluxlearn">
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.schoolName}>{data.school.name}</Text>
            <Text style={{ fontSize: 9, color: tokens.muted }}>
              {data.school.address}
            </Text>
          </View>
          <View>
            <Text style={styles.metaLabel}>Receipt</Text>
            <Text style={{ fontSize: 13, fontWeight: 600 }}>
              {data.receiptNumber}
            </Text>
            <Text style={{ fontSize: 9, color: tokens.muted }}>
              {formatDate(data.receivedAt, data.locale)}
            </Text>
          </View>
        </View>

        <Text style={styles.title}>
          Payment received from {data.student.firstName} {data.student.lastName}{" "}
          ({data.student.admissionNumber})
        </Text>

        <View style={styles.metaRow}>
          <View>
            <Text style={styles.metaLabel}>Invoice</Text>
            <Text>{data.invoice.invoiceNumber}</Text>
          </View>
          <View>
            <Text style={styles.metaLabel}>Period</Text>
            <Text>{data.invoice.periodKey}</Text>
          </View>
          <View>
            <Text style={styles.metaLabel}>Method</Text>
            <Text>
              {paymentMethodLabel(data.method)}
              {data.reference ? ` · ${data.reference}` : ""}
            </Text>
          </View>
        </View>

        <View style={styles.table}>
          {data.invoice.lines.map((line, i) => (
            <View key={i} style={styles.row}>
              <Text style={styles.cellName}>{line.name}</Text>
              <Text style={styles.cellAmount}>
                {formatCurrency(line.amount, data.locale)}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.totalsRow}>
          <Text>Invoice total</Text>
          <Text>{formatCurrency(data.invoice.totalAmount, data.locale)}</Text>
        </View>
        {data.invoice.amountWaived > 0 ? (
          <View style={styles.totalsRow}>
            <Text>Waived</Text>
            <Text>
              {formatCurrency(data.invoice.amountWaived, data.locale)}
            </Text>
          </View>
        ) : null}
        <View style={styles.totalsRow}>
          <Text style={styles.paid}>This payment</Text>
          <Text style={styles.paid}>
            {formatCurrency(data.amountPaid, data.locale)}
          </Text>
        </View>
        <View style={styles.totalsRow}>
          <Text>Total paid to date</Text>
          <Text>{formatCurrency(data.invoice.amountPaid, data.locale)}</Text>
        </View>
        <View style={styles.totalsRow}>
          <Text>Balance remaining</Text>
          <Text>{formatCurrency(data.invoice.remaining, data.locale)}</Text>
        </View>

        <Text style={styles.footer}>
          Generated by fluxlearn · https://fluxlearn.com
        </Text>
      </Page>
    </Document>
  );
}
