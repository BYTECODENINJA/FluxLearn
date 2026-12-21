import { describe, expect, it } from "vitest";
import {
  auditChanges,
  formatAuditValue,
  normalizeAuditValue,
} from "./audit_diff";

describe("auditChanges", () => {
  it("lists only the fields an update changed, ignoring bookkeeping", () => {
    const before = {
      _id: "1",
      name: "North loop",
      capacity: 40,
      updatedAt: "a",
      stops: [],
    };
    const after = {
      _id: "1",
      name: "North loop",
      capacity: 45,
      updatedAt: "b",
      stops: [{ name: "X" }],
    };
    expect(auditChanges(before, after)).toEqual([
      { field: "capacity", before: 40, after: 45 },
      { field: "stops", before: [], after: [{ name: "X" }] },
    ]);
  });

  it("shows every field of a create or delete", () => {
    expect(auditChanges(null, { name: "A", createdBy: "u" })).toEqual([
      { field: "name", before: undefined, after: "A" },
    ]);
    expect(auditChanges({ name: "A" }, null)).toEqual([
      { field: "name", before: "A", after: undefined },
    ]);
  });

  it("handles empty and non-object snapshots", () => {
    expect(auditChanges(null, null)).toEqual([]);
    expect(auditChanges(undefined, 3)).toEqual([
      { field: "value", before: null, after: 3 },
    ]);
  });
});

describe("formatAuditValue", () => {
  it("renders blanks as a dash and objects as JSON", () => {
    expect(formatAuditValue(undefined)).toBe("—");
    expect(formatAuditValue("")).toBe("—");
    expect(formatAuditValue(false)).toBe("false");
    expect(formatAuditValue({ a: 1 })).toBe('{"a":1}');
  });
});

// How an ObjectId used to be stored: its internal fields, 3 bytes each.
const legacyId = { i0: 0x6aef04, i1: 0x09d7d9, i2: 0x29adff, i3: 0x6ce32a };

describe("legacy ObjectId snapshots", () => {
  it("reads the stored id parts back as the hex id", () => {
    expect(normalizeAuditValue(legacyId)).toBe("6aef0409d7d929adff6ce32a");
    expect(formatAuditValue(legacyId)).toBe("6aef0409d7d929adff6ce32a");
    expect(formatAuditValue([legacyId])).toBe('["6aef0409d7d929adff6ce32a"]');
  });

  it("compares a legacy id with the same id stored as a string", () => {
    expect(
      auditChanges(
        { ownerUserId: legacyId, status: "pending_approval" },
        { ownerUserId: "6aef0409d7d929adff6ce32a", status: "active" }
      )
    ).toEqual([
      { field: "status", before: "pending_approval", after: "active" },
    ]);
  });

  it("leaves look-alike objects alone", () => {
    expect(normalizeAuditValue({ i0: 1, i1: 2 })).toEqual({ i0: 1, i1: 2 });
    expect(normalizeAuditValue({ i0: 1, i1: 2, i2: 3, i3: "x" })).toEqual({
      i0: 1,
      i1: 2,
      i2: 3,
      i3: "x",
    });
  });
});
