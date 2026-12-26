import { expect, test } from "@playwright/test";
import { ACCOUNTS, login } from "./helpers";

// every page works on a phone without sideways scrolling.
const PAGES = [
  "/app",
  "/app/students",
  "/app/attendance",
  "/app/timetable",
  "/app/reports",
  "/app/library",
  "/app/hostel",
];

test("admin pages fit a phone screen", async ({ page }) => {
  await login(page, ACCOUNTS.admin);
  for (const path of PAGES) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(1);
  }
});

test("the public menu opens on a tablet", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("link", { name: "Pricing" })).toBeVisible();
});

test("the menu opens from the header on a phone", async ({ page }) => {
  await login(page, ACCOUNTS.parent);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(
    page.getByRole("link", { name: "My children", exact: true }).last()
  ).toBeVisible();
});
