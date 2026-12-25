import * as React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import { tokens } from "@fluxlearn/ui/pdf_tokens";
import { formatDate, type Locale } from "../../utils/format.js";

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
  metaLabel: {
    color: tokens.muted,
    fontSize: 9,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  title: { fontSize: 13, fontWeight: 600, marginTop: 6 },
  sub: { fontSize: 9, color: tokens.muted, marginTop: 2 },
  table: { marginTop: 16, borderTopWidth: 1, borderTopColor: tokens.border },
  row: {
    flexDirection: "row",
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: tokens.border,
  },
  head: {
    fontSize: 9,
    color: tokens.muted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  cSubject: { flex: 1, fontSize: 10 },
  cNum: { width: 70, fontSize: 10, textAlign: "right" },
  cLetter: { width: 50, fontSize: 10, textAlign: "center" },
  totals: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 12,
  },
  strong: { fontWeight: 700, color: tokens.brand, fontSize: 12 },
  remarksHeader: {
    fontSize: 10,
    fontWeight: 600,
    marginTop: 20,
    marginBottom: 4,
  },
  remark: { fontSize: 9, marginBottom: 4 },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 32,
    right: 32,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: tokens.border,
    fontSize: 8,
    color: tokens.muted,
    flexDirection: "row",
    justifyContent: "space-between",
  },
});

export interface ReportCardData {
  documentNumber: string;
  generatedAt: Date;
  school: { name: string; address: string };
  student: { firstName: string; lastName: string; admissionNumber: string };
  placement: {
    className: string | null;
    sectionName: string | null;
    rollNumber: string | null;
  };
  exam: { name: string; startDate: Date; endDate: Date };
  rows: {
    subject: string;
    marksObtained: number;
    maxMarks: number;
    percentage: number;
    letter: string;
  }[];
  totals: {
    marksObtained: number;
    maxMarks: number;
    percentage: number;
    letter: string;
  };
  attendance: { present: number; total: number; rate: number } | null;
  remarks: { type: string; body: string }[];
  locale?: Locale;
}

export function ReportCardPdf({ data }: { data: ReportCardData }) {
  const placement = [data.placement.className, data.placement.sectionName]
    .filter(Boolean)
    .join(" · ");

  return (
    <Document title={`Report card ${data.documentNumber}`} author="fluxlearn">
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.schoolName}>{data.school.name}</Text>
            <Text style={{ fontSize: 9, color: tokens.muted }}>
              {data.school.address}
            </Text>
          </View>
          <View>
            <Text style={styles.metaLabel}>Report card</Text>
            <Text style={{ fontSize: 11, fontWeight: 600 }}>
              {data.documentNumber}
            </Text>
          </View>
        </View>

        <Text style={styles.title}>
          {data.student.firstName} {data.student.lastName} ·{" "}
          {data.student.admissionNumber}
        </Text>
        <Text style={styles.sub}>
          {placement || "Not placed in a class"}
          {data.placement.rollNumber
            ? ` · Roll ${data.placement.rollNumber}`
            : ""}
        </Text>
        <Text style={styles.sub}>
          {data.exam.name} · {formatDate(data.exam.startDate, data.locale)} –{" "}
          {formatDate(data.exam.endDate, data.locale)}
        </Text>

        <View style={styles.table}>
          <View style={styles.row}>
            <Text style={[styles.cSubject, styles.head]}>Subject</Text>
            <Text style={[styles.cNum, styles.head]}>Marks</Text>
            <Text style={[styles.cNum, styles.head]}>Out of</Text>
            <Text style={[styles.cNum, styles.head]}>%</Text>
            <Text style={[styles.cLetter, styles.head]}>Grade</Text>
          </View>
          {data.rows.length === 0 ? (
            <View style={styles.row}>
              <Text style={[styles.cSubject, { color: tokens.muted }]}>
                No marks entered for this exam yet.
              </Text>
            </View>
          ) : (
            data.rows.map((r, i) => (
              <View key={i} style={styles.row}>
                <Text style={styles.cSubject}>{r.subject}</Text>
                <Text style={styles.cNum}>{r.marksObtained}</Text>
                <Text style={styles.cNum}>{r.maxMarks}</Text>
                <Text style={styles.cNum}>{r.percentage.toFixed(1)}</Text>
                <Text style={styles.cLetter}>{r.letter}</Text>
              </View>
            ))
          )}
        </View>

        {data.rows.length > 0 ? (
          <View style={styles.totals}>
            <Text style={styles.strong}>
              Total {data.totals.marksObtained} / {data.totals.maxMarks}
            </Text>
            <Text style={styles.strong}>
              {data.totals.percentage.toFixed(1)}% · {data.totals.letter}
            </Text>
          </View>
        ) : null}

        {data.attendance ? (
          <Text style={[styles.sub, { marginTop: 10 }]}>
            Attendance this academic year: {data.attendance.present} of{" "}
            {data.attendance.total} days ({data.attendance.rate.toFixed(1)}%)
          </Text>
        ) : null}

        {data.remarks.length > 0 ? (
          <View>
            <Text style={styles.remarksHeader}>Teacher remarks</Text>
            {data.remarks.map((r, i) => (
              <Text key={i} style={styles.remark}>
                {r.type.charAt(0).toUpperCase() + r.type.slice(1)}: {r.body}
              </Text>
            ))}
          </View>
        ) : null}

        <View style={styles.footer} fixed>
          <Text>Generated by fluxlearn · https://fluxlearn.com</Text>
          <Text>{formatDate(data.generatedAt, data.locale)}</Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              `${pageNumber} / ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );
}
