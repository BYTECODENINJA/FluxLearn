import { expect, test } from "@playwright/test";
import { ACCOUNTS, expectNav, login, PASSWORD } from "./helpers";

test("a wrong password is refused", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(ACCOUNTS.admin);
  await page.getByLabel("Password", { exact: true }).fill(`${PASSWORD}-wrong`);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/login/u);
  await expect(page.getByRole("alert").first()).toBeVisible();
});

test("the super admin lands on the platform console", async ({ page }) => {
  await login(page, ACCOUNTS.superAdmin);
  await expect(page).toHaveURL(/\/platform/u);
  await expectNav(page, ["All schools", "Approvals", "Users"]);
});

test("the school admin sees the whole school", async ({ page }) => {
  await login(page, ACCOUNTS.admin);
  await expect(page.getByRole("heading", { name: /Welcome/u })).toBeVisible();
  await expectNav(page, [
    "Students",
    "Teachers",
    "Fees",
    "Payroll",
    "Reports",
    "Members & roles",
    "Admissions",
    "Library",
    "Transport",
    "Hostel",
  ]);
  await expect(page.getByText("Fees outstanding")).toBeVisible();
});

test("the accountant sees finance but not academics", async ({ page }) => {
  await login(page, ACCOUNTS.accountant);
  await expectNav(
    page,
    ["Fees", "Payroll"],
    ["Gradebook", "Members & roles", "Admissions"]
  );
});

test("a teacher gets their own classes, not the school's money", async ({
  page,
}) => {
  await login(page, ACCOUNTS.teacher);
  await expect(
    page.getByRole("heading", { name: "Teaching today" })
  ).toBeVisible();
  await expectNav(
    page,
    ["My classes", "My attendance", "My payslips", "Timetable", "Gradebook"],
    ["Fees", "Payroll", "Reports"]
  );
  await expect(page.getByText("Fees outstanding")).toHaveCount(0);
});

test("a parent gets their children", async ({ page }) => {
  await login(page, ACCOUNTS.parent);
  await expect(
    page.getByRole("heading", { name: "My children" })
  ).toBeVisible();
  await expectNav(
    page,
    ["My children", "Timetable", "Leave"],
    ["Students", "Fees", "Gradebook", "Student attendance"]
  );
});

test("a student gets their own record", async ({ page }) => {
  await login(page, ACCOUNTS.student);
  await expect(
    page.getByRole("heading", { name: "My progress" })
  ).toBeVisible();
  await expectNav(
    page,
    ["My attendance", "My grades", "My fees", "Library"],
    ["Students", "Fees", "Gradebook"]
  );
});

test("staff see their own attendance and pay", async ({ page }) => {
  await login(page, ACCOUNTS.staff);
  await expect(page.getByRole("heading", { name: "My work" })).toBeVisible();
  await expectNav(
    page,
    ["My attendance", "My payslips", "Leave"],
    ["Students", "Fees"]
  );
});
