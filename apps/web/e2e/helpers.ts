import { expect, type Page } from "@playwright/test";

// Demo accounts created by `pnpm seed` (docs/demo-data.md).
export const PASSWORD = process.env.E2E_PASSWORD ?? "fluxlearn@2026";
export const ACCOUNTS = {
  superAdmin: "superadmin@fluxlearn.example",
  admin: "admin@greenfield.example",
  principal: "principal@greenfield.example",
  accountant: "accountant@greenfield.example",
  teacher: "teacher@greenfield.example",
  staff: "staff@greenfield.example",
  parent: "parent@greenfield.example",
  student: "student@greenfield.example",
} as const;

export async function login(
  page: Page,
  email: string,
  password = PASSWORD
): Promise<void> {
  // Wait for the form to hydrate: under `next dev` a click that lands first
  // submits the form natively and reloads /login.
  await page.goto("/login", { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL(/\/(app|platform|welcome)(\/|$|\?)/u);
  // Let the post-login client redirect and the first data load settle, so the
  // test's own navigation isn't interrupted by it.
  await page.waitForLoadState("networkidle");
}

export function sidebar(page: Page) {
  return page.getByRole("complementary", { name: "Dashboard" });
}

export async function expectNav(
  page: Page,
  visible: string[],
  hidden: string[] = []
): Promise<void> {
  const nav = sidebar(page);
  for (const label of visible) {
    await expect(
      nav.getByRole("link", { name: label, exact: true })
    ).toBeVisible();
  }
  for (const label of hidden) {
    await expect(
      nav.getByRole("link", { name: label, exact: true })
    ).toHaveCount(0);
  }
}

/**
 * Open a row's "Actions for ..." menu and pick an item. Lists re-render once
 * their search/filter fetch lands, which remounts the trigger and closes an
 * open menu - so wait for the network to settle and retry if it closes.
 */
export async function pickRowAction(
  page: Page,
  trigger: string | RegExp,
  item: string
): Promise<void> {
  await page.waitForLoadState("networkidle");
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await page.getByRole("button", { name: trigger }).first().click();
    const entry = page.getByRole("menuitem", { name: item });
    try {
      await entry.click({ timeout: 5_000 });
      return;
    } catch (err) {
      if (attempt === 3) throw err;
      await page.keyboard.press("Escape");
      await page.waitForLoadState("networkidle");
    }
  }
}
