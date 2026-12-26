import { expect, test } from "@playwright/test";
import { ACCOUNTS, login, pickRowAction } from "./helpers";

test("the admin edits a period in a section's timetable", async ({ page }) => {
  await login(page, ACCOUNTS.admin);
  await page.goto("/app/timetable");
  await page.getByLabel("Section").selectOption({ index: 1 });
  await page.getByRole("button", { name: /Monday period 1/u }).click();
  await page.getByLabel("Room").fill("Lab 1");
  await page.getByRole("button", { name: "Save period" }).click();
  await expect(page.getByText("Period saved.")).toBeVisible();
  await expect(page.getByText(/Lab 1/u).first()).toBeVisible();
});

test("the library issues a copy and takes it back", async ({ page }) => {
  await login(page, ACCOUNTS.admin);
  // Pick a book with a free copy, so the test works on a fresh seed and on a
  // database earlier runs (or people) have used. It returns the exact loan
  // it made, so it leaves the catalogue as it found it.
  const books = (await (
    await page.request.get("/api/v1/library/books?pageSize=100")
  ).json()) as {
    data: { title: string; available: number }[];
  };
  const book = books.data.find(
    (b) => b.available > 0 && !/[()]/u.test(b.title)
  );
  expect(book, "a book with a free copy").toBeTruthy();
  const title = book!.title;
  await page.goto(`/app/library?q=${encodeURIComponent(title)}`);
  await pickRowAction(page, `Actions for ${title}`, "Issue a copy");
  // Search for a real student from the seeded school by first name.
  const students = await page.request.get("/api/v1/students?pageSize=1");
  const first = ((await students.json()) as { data: { firstName: string }[] })
    .data[0]!.firstName;
  await page.getByPlaceholder(/Search students/u).fill(first);
  // Scope to the search results: the Borrower select's native <option>s also match.
  const option = page
    .getByRole("listbox", { name: "Search results" })
    .getByRole("option")
    .first();
  const borrower = (
    (await option.locator("span.font-medium").first().textContent()) ?? ""
  ).trim();
  await option.click();
  await page.getByRole("button", { name: "Issue", exact: true }).click();
  await expect(page.getByText(/issued to/u)).toBeVisible();
  await page.getByRole("tab", { name: "Loans" }).click();
  const loan = page
    .getByRole("row")
    .filter({ hasText: title })
    .filter({ hasText: borrower })
    .first();
  // exact: the "Returned" filter chip would otherwise match.
  await loan.getByRole("button", { name: "Return", exact: true }).click();
  await expect(page.getByText("Returned.")).toBeVisible();
});

test("transport and hostel show capacity", async ({ page }) => {
  await login(page, ACCOUNTS.admin);
  await page.goto("/app/transport");
  await expect(page.getByText("North loop")).toBeVisible();
  await page.goto("/app/hostel");
  await expect(page.getByText("Kente House")).toBeVisible();
});

test("a parent asks for leave for their child", async ({ page }) => {
  await login(page, ACCOUNTS.parent);
  await page.goto("/app/leave");
  await page.getByRole("button", { name: "Request leave" }).click();
  await page.getByLabel("For").selectOption({ index: 1 });
  await page.getByLabel("Reason").fill("Hospital appointment.");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Request sent.")).toBeVisible();
});
