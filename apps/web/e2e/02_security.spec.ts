import { expect, test } from "@playwright/test";
import { ACCOUNTS, login } from "./helpers";

// own-scope data stays own-scope, even when the API is
// called directly with the user's session.
test("students don't get school-wide numbers from the API", async ({
  page,
}) => {
  await login(page, ACCOUNTS.student);
  const res = await page.request.get("/api/v1/dashboard/summary");
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as { data: Record<string, unknown> };
  expect(body.data.counts).toBeNull();
  expect(body.data.finance).toBeNull();
});

test("a student can't read the fee ledger or another student's record", async ({
  page,
}) => {
  await login(page, ACCOUNTS.student);
  expect((await page.request.get("/api/v1/fee-invoices")).status()).toBe(403);
  const all = await page.request.get("/api/v1/attendance/history?pageSize=100");
  const rows = ((await all.json()) as { data: { studentId: string }[] }).data;
  expect(new Set(rows.map((r) => r.studentId)).size).toBeLessThanOrEqual(1);
});

test("a parent can't open a child who isn't theirs", async ({ page }) => {
  await login(page, ACCOUNTS.parent);
  const res = await page.request.get(
    "/api/v1/student-records/000000000000000000000001"
  );
  expect(res.status()).toBe(404);
});

test("a teacher can't manage roles or the library", async ({ page }) => {
  await login(page, ACCOUNTS.teacher);
  expect((await page.request.get("/api/v1/members")).status()).toBe(403);
  const csrf =
    (await page.context().cookies()).find((c) => c.name === "fluxlearn_csrf")
      ?.value ?? "";
  const res = await page.request.post("/api/v1/library/books", {
    data: { title: "Not allowed" },
    headers: { "x-csrf-token": csrf },
  });
  expect(res.status()).toBe(403);
});

test("signed-out visitors are sent to log in", async ({ page }) => {
  await page.goto("/app/students");
  await expect(page).toHaveURL(/\/login\?next=/u);
});
