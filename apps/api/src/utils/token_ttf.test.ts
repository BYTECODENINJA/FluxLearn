import { describe, expect, it } from "vitest";
import { expiresIn, formatDuration } from "./token_ttl.js";

describe("formatDuration", () => {
  it("says hours when the lifetime is whole hours", () => {
    expect(formatDuration(60)).toBe("1 hour");
    expect(formatDuration(24 * 60)).toBe("24 hours");
    expect(formatDuration(72 * 60)).toBe("72 hours");
  });

  it("says minutes otherwise", () => {
    expect(formatDuration(30)).toBe("30 minutes");
    expect(formatDuration(90)).toBe("90 minutes");
    expect(formatDuration(1)).toBe("1 minute");
  });
});

describe("expiresIn", () => {
  it("adds the lifetime in minutes", () => {
    expect(expiresIn(60, Date.UTC(2026, 10, 7, 9)).toISOString()).toBe(
      "2026-11-07T10:00:00.000Z"
    );
  });
});
