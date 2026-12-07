import { describe, expect, it } from "vitest";
import { isDemoPage } from "./mode";

describe("isDemoPage", () => {
  it("covers the pages the demo school serves end to end", () => {
    for (const page of [
      "/app",
      "/app/students",
      "/app/students/abc",
      "/app/classes/abc",
      "/app/staff",
      "/app/staff-attendance",
      "/app/gradebook",
      "/platform",
      "/platform/schools",
    ]) {
      expect(isDemoPage(page)).toBe(true);
    }
  });

  it("leaves pages with real-only data on the real API", () => {
    for (const page of [
      "/app/fees",
      "/app/payroll",
      "/app/transport",
      "/app/library",
      "/app/hostel",
      "/app/timetable",
      "/app/leave",
      "/app/admissions",
      "/app/my/grades",
      "/app/my/attendance",
      "/app/children/abc",
      "/app/settings",
      "/platform/schools/abc",
      "/platform/users",
    ]) {
      expect(isDemoPage(page)).toBe(false);
    }
  });
});
