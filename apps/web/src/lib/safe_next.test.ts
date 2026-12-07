import { describe, expect, it } from "vitest";
import { currentNextPath, loginHref, safeNextPath } from "./safe_next";

describe("safeNextPath", () => {
  it("keeps the query string and hash of a relative path", () => {
    expect(safeNextPath("/admin-transfer?token=abc123")).toBe(
      "/admin-transfer?token=abc123"
    );
    expect(safeNextPath("/app/fees?checkout=success#top")).toBe(
      "/app/fees?checkout=success#top"
    );
    expect(safeNextPath("/app")).toBe("/app");
  });

  it("rejects anything that could leave the origin", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example/x",
      "/\\evil.example",
      "\\\\evil.example",
      "javascript:alert(1)",
      "app/fees",
      "/\tevil",
      "",
      null,
      undefined,
    ]) {
      expect(safeNextPath(bad)).toBeNull();
    }
  });
});

describe("loginHref", () => {
  it("round-trips a tokened link through ?next=", () => {
    const here = currentNextPath({
      pathname: "/admin-transfer",
      search: "?token=a%2Bb",
      hash: "",
    });
    const href = loginHref(here);
    expect(href).toBe("/login?next=%2Fadmin-transfer%3Ftoken%3Da%252Bb");

    const next = new URL(href, "https://fluxlearn.test").searchParams.get(
      "next"
    );
    expect(safeNextPath(next)).toBe("/admin-transfer?token=a%2Bb");
  });

  it("falls back to plain /login for unsafe targets", () => {
    expect(loginHref("//evil.example")).toBe("/login");
  });
});
