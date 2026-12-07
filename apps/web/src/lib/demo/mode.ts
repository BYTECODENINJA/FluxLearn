// Demo ("Load sample") mode switch, readable outside React (the API client
// checks it on every request). Toggled by SampleModeProvider.

let demoOn = false;

export function isDemoMode(): boolean {
  return demoOn;
}

export function setDemoMode(on: boolean): void {
  demoOn = on;
}

// School-data routes served by the in-browser demo school. Everything else -
// auth, notifications, finance, platform - still goes to the real API.
const DEMO_ROOTS = new Set([
  "academic-years",
  "subjects",
  "classes",
  "sections",
  "teachers",
  "students",
  "parents",
  "staff",
  "enrollments",
  "attendance",
  "staff-attendance",
  "exams",
  "grades",
  "remarks",
  "dashboard",
  // Admin student profile + reports read the demo school too.
  "student-records",
  "reports",
]);

export function isDemoPath(path: string): boolean {
  const root = path.split("?")[0]!.split("/").filter(Boolean)[0];
  return root !== undefined && DEMO_ROOTS.has(root);
}

// Pages that run entirely on sample data while "Load sample" is on: the
// school-data pages the demo school serves end to end, the school dashboard,
// and the platform pages backed by static samples. Every other page (fees,
// payroll, facilities, leave, admissions, a member's own records, ..) mixes in
// routes the demo school doesn't model, so it always shows real data - even
// with sample mode on - instead of combining demo ids with the real API.
const DEMO_PAGE_PREFIXES = [
  "/app/academic-years",
  "/app/subjects",
  "/app/classes",
  "/app/students",
  "/app/teachers",
  "/app/parents",
  "/app/staff",
  "/app/attendance",
  "/app/staff-attendance",
  "/app/exams",
  "/app/gradebook",
  "/app/remarks",
  "/app/reports",
];
const DEMO_PAGES_EXACT = new Set([
  "/app",
  "/platform",
  "/platform/schools",
  "/platform/approvals",
]);

export function isDemoPage(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/u, "") : pathname;
  if (DEMO_PAGES_EXACT.has(path)) return true;
  return DEMO_PAGE_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`)
  );
}
