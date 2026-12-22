import { describe, expect, it } from "vitest";
import type { Permission } from "@fluxlearn/types/Permission";
import { ROLE_PERMISSIONS } from "../../rbac/permissions.js";
import { decideStudentAccess } from "../student_access.js";

const as = (role: keyof typeof ROLE_PERMISSIONS) => {
  const set = new Set<Permission>(ROLE_PERMISSIONS[role]);
  return (p: Permission) => set.has(p);
};
const none = { isSelf: false, isChild: false, teaches: false };

describe("decideStudentAccess", () => {
  it("school admin reads every area, including staff-only remarks", () => {
    const a = decideStudentAccess(as("school_admin"), none);
    expect(a).toMatchObject({
      relation: "school",
      attendance: true,
      grades: true,
      fees: true,
    });
    expect(a.remarks).toEqual(["private", "parent", "public"]);
  });

  it("accountant sees fees and profile but no academics", () => {
    const a = decideStudentAccess(as("accountant"), none);
    expect(a).toMatchObject({
      profile: true,
      fees: true,
      pay: true,
      attendance: false,
      grades: false,
    });
    expect(a.remarks).toEqual([]);
  });

  it("teacher sees academics only for students in their own sections", () => {
    const mine = decideStudentAccess(as("teacher"), { ...none, teaches: true });
    expect(mine).toMatchObject({
      relation: "teacher",
      attendance: true,
      grades: true,
      fees: false,
    });
    expect(mine.remarks).toEqual(["private", "parent", "public"]);

    const other = decideStudentAccess(as("teacher"), none);
    expect(other).toMatchObject({
      attendance: false,
      grades: false,
      fees: false,
    });
    expect(other.remarks).toEqual([]);
  });

  it("student reads their own record and only public remarks", () => {
    const a = decideStudentAccess(as("student"), { ...none, isSelf: true });
    expect(a).toMatchObject({
      relation: "self",
      profile: true,
      attendance: true,
      grades: true,
      fees: true,
      pay: true,
    });
    expect(a.remarks).toEqual(["public"]);
  });

  it("student cannot read another student", () => {
    const a = decideStudentAccess(as("student"), none);
    expect(a).toMatchObject({
      relation: null,
      profile: false,
      attendance: false,
      grades: false,
      fees: false,
      pay: false,
    });
    expect(a.remarks).toEqual([]);
  });

  it("parent reads a linked child, including parent-visible remarks", () => {
    const a = decideStudentAccess(as("parent"), { ...none, isChild: true });
    expect(a).toMatchObject({
      relation: "child",
      attendance: true,
      grades: true,
      fees: true,
      pay: true,
    });
    expect(a.remarks).toEqual(["parent", "public"]);
  });

  it("parent cannot read a child that isn't theirs", () => {
    const a = decideStudentAccess(as("parent"), none);
    expect(a).toMatchObject({ profile: false, attendance: false, fees: false });
  });

  it("non-teaching staff see nothing of a student", () => {
    const a = decideStudentAccess(as("staff"), none);
    expect(a).toMatchObject({
      profile: false,
      attendance: false,
      grades: false,
      fees: false,
      pay: false,
    });
  });
});
