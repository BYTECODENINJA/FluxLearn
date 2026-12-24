import { describe, expect, it } from "vitest";
import { escapeCell, toCsv } from "./csv.service.js";

describe("csv formula injection (OWASP)", () => {
  it.each([
    ['=HYPERLINK("http://evil")', `"'=HYPERLINK(""http://evil"")"`],
    ["+SUM(A1:A9)", "'+SUM(A1:A9)"],
    ["-2+3+cmd|' /C calc'!A0", "'-2+3+cmd|' /C calc'!A0"],
    ["@SUM(1,2)", `"'@SUM(1,2)"`],
    ["\t=1+1", "'\t=1+1"],
    ["\r=1+1", `"'` + "\r=1+1" + `"`],
  ])("neutralises %j", (input, expected) => {
    expect(escapeCell(input)).toBe(expected);
  });

  it("leaves plain numbers and ordinary text alone", () => {
    expect(escapeCell("-12.50")).toBe("-12.50");
    expect(escapeCell(-3)).toBe("-3");
    expect(escapeCell("+44")).toBe("+44");
    expect(escapeCell("Amira Hossain")).toBe("Amira Hossain");
    expect(escapeCell("a, b")).toBe('"a, b"');
    expect(escapeCell(null)).toBe("");
  });

  it("applies to every cell of an export, headers included", () => {
    const csv = toCsv(
      [{ note: "=1+1", name: "Ada" }],
      [
        { key: "note", header: "Note" },
        { key: "name", header: "Name" },
      ]
    );
    expect(csv).toBe("Note,Name\n'=1+1,Ada\n");
  });
});
