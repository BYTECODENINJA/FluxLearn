import { describe, expect, it } from "vitest";
import { queryBoolean } from "./common.js";

describe("queryBoolean", () => {
  it.each([
    ["true", true],
    ["1", true],
    [true, true],
    ["false", false],
    ["0", false],
    [false, false],
  ] as const)("reads %j as %s", (input, expected) => {
    expect(queryBoolean.parse(input)).toBe(expected);
  });

  it("rejects other strings (z.coerce.boolean would read 'false' as true)", () => {
    expect(queryBoolean.safeParse("no").success).toBe(false);
    expect(queryBoolean.safeParse("").success).toBe(false);
  });
});
