import { describe, expect, it } from "vitest";
import { ttlToMs } from "./jwt.js";

describe("ttlToMs", () => {
  it("converts minutes to milliseconds", () => {
    expect(ttlToMs("15m")).toBe(15 * 60 * 1000);
    expect(ttlToMs("1m")).toBe(60 * 1000);
    expect(ttlToMs("30min")).toBe(30 * 60 * 1000);
  });

  it("converts days to milliseconds", () => {
    expect(ttlToMs("7d")).toBe(7 * 24 * 60 * 60 * 1000);
    expect(ttlToMs("1d")).toBe(24 * 60 * 60 * 1000);
  });

  it("converts seconds to milliseconds", () => {
    expect(ttlToMs("30s")).toBe(30 * 1000);
    expect(ttlToMs("1s")).toBe(1000);
  });

  it("converts hours to milliseconds", () => {
    expect(ttlToMs("2h")).toBe(2 * 60 * 60 * 1000);
    expect(ttlToMs("1hour")).toBe(60 * 60 * 1000);
  });

  it("converts weeks and years", () => {
    expect(ttlToMs("1w")).toBe(7 * 24 * 60 * 60 * 1000);
    expect(ttlToMs("1y")).toBe(365 * 24 * 60 * 60 * 1000);
  });

  it("handles numeric input and milliseconds", () => {
    expect(ttlToMs(5000)).toBe(5000);
    expect(ttlToMs("5000ms")).toBe(5000);
    expect(ttlToMs("5000")).toBe(5000);
  });

  it("throws error for invalid format", () => {
    expect(() => ttlToMs("invalid")).toThrow(/Invalid TTL format/);
    expect(() => ttlToMs("")).toThrow(/Invalid TTL format/);
  });
});
