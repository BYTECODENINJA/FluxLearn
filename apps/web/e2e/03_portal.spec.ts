import { expect, test } from "@playwright/test";
import { ACCOUNTS, login } from "./helpers";

test("a parent opens a child and moves through the record", async ({
  page,
}) => {
  await login(page, ACCOUNTS.parent);
  await page.getByRole("link", { name: "My children", exact: true }).click();
  await page.locator("main a[href^='/app/children/']").first().click();
  await expect(page.getByRole("tab", { name: "Attendance" })).toBeVisible();
  await page.getByRole("tab", { name: "Grades" }).click();
  await expect(page.getByText(/Term 1/u).first()).toBeVisible();
  await page.getByRole("tab", { name: "Fees" }).click();
  await expect(page.getByText("Invoices")).toBeVisible();
  await expect(page.getByText("Bus, room & library")).toBeVisible();
});

test("a student sees marks and a report card link", async ({ page }) => {
  await login(page, ACCOUNTS.student);
  await page.goto("/app/my/grades");
  await expect(page.getByText(/Term 1/u).first()).toBeVisible();
  const link = page.getByRole("link", { name: "Report card" }).first();
  await expect(link).toHaveAttribute("href", /report-card\.pdf\?examId=/u);
  const pdf = await page.request.get((await link.getAttribute("href"))!);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
});

test("a teacher's classes and week", async ({ page }) => {
  await login(page, ACCOUNTS.teacher);
  await page.goto("/app/my/classes");
  await expect(page.getByText("Grade 3").first()).toBeVisible();
  await page.goto("/app/timetable");
  await expect(page.getByRole("tab", { name: "My week" })).toBeVisible();
});

test("staff download a payslip", async ({ page }) => {
  await login(page, ACCOUNTS.staff);
  await page.goto("/app/my/payslips");
  const link = page.getByRole("link", { name: "PDF" }).first();
  await expect(link).toBeVisible();
  const pdf = await page.request.get((await link.getAttribute("href"))!);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
});

test("everyone can update their profile", async ({ page }) => {
  await login(page, ACCOUNTS.staff);
  await page.goto("/app/profile");
  // A new number every run: re-saving the stored value leaves the form clean
  // and "Save changes" disabled.
  await page.getByLabel("Phone").fill(`+1 555 ${String(Date.now()).slice(-7)}`);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
  await expect(page.getByText("This device")).toBeVisible();
});
