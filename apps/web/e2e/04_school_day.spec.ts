import { expect, test } from "@playwright/test";
import { ACCOUNTS, login, pickRowAction } from "./helpers";

// The core school-day flow on the seeded school: set up a class
// enroll, take attendance, record a payment, handle leave.
test("admin adds a section and enrolls a new applicant into it", async ({
  page,
}) => {
  await login(page, ACCOUNTS.admin);
  // Each run enrolls one offered applicant. When a re-used database has none
  // left, file a new application and move it to "offered" through the API.
  const offered = await page.request.get(
    "/api/v1/admissions?status=offered&pageSize=1"
  );
  if (((await offered.json()) as { data: unknown[] }).data.length === 0) {
    const csrf =
      (await page.context().cookies()).find((c) => c.name === "fluxlearn_csrf")
        ?.value ?? "";
    const years = (await (
      await page.request.get("/api/v1/academic-years?pageSize=100")
    ).json()) as {
      data: { _id: string; isCurrent: boolean }[];
    };
    const year = years.data.find((y) => y.isCurrent) ?? years.data[0]!;
    const classes = (await (
      await page.request.get(
        `/api/v1/classes?academicYearId=${year._id}&pageSize=1`
      )
    ).json()) as { data: { _id: string }[] };
    const created = await page.request.post("/api/v1/admissions", {
      headers: { "x-csrf-token": csrf },
      data: {
        academicYearId: year._id,
        desiredClassId: classes.data[0]!._id,
        firstName: "Noa",
        lastName: `E2E${String(Date.now()).slice(-5)}`,
        guardianFirstName: "Lee",
        guardianLastName: "Guardian",
      },
    });
    expect(created.status()).toBe(201);
    const app = ((await created.json()) as { data: { _id: string } }).data;
    const moved = await page.request.post(
      `/api/v1/admissions/${app._id}/status`,
      {
        headers: { "x-csrf-token": csrf },
        data: { status: "offered" },
      }
    );
    expect(moved.ok()).toBe(true);
  }
  await page.goto("/app/admissions?status=offered");
  const row = page.getByRole("row").filter({ hasText: "APP-" }).first();
  const name =
    (
      await row.locator("td").first().locator("span span").first().textContent()
    )?.trim() ?? "";
  const who =
    (await row
      .getByRole("button", { name: /Actions for/u })
      .getAttribute("aria-label")) ?? /Actions for/u;
  await pickRowAction(page, who, "Enroll");
  // The first section with a free seat (full ones are disabled in the list).
  const section = page.getByLabel("Section");
  const seat = await section
    .locator("option:not([disabled]):not([value=''])")
    .first()
    .getAttribute("value");
  expect(seat, "a section with a free seat").toBeTruthy();
  section.selectOption(seat!);
  await page.getByLabel("Admission number").fill(`E2E-${Date.now()}`);
  await page.getByRole("button", { name: "Enroll" }).click();
  await expect(page.getByText(/is now a student/u)).toBeVisible();
  await page.goto(
    `/app/students?q=${encodeURIComponent(name.split(" ")[0] ?? "")}`
  );
  await expect(page.getByRole("link", { name }).first()).toBeVisible();
});

test("a teacher takes the register for their section", async ({ page }) => {
  await login(page, ACCOUNTS.teacher);
  await page.goto("/app/attendance");
  await page.locator("main ul li button").first().click();
  await page.getByRole("button", { name: /All present/u }).click();
  const save = page.getByRole("button", { name: "Save attendance" });
  // The seed takes most of today's registers. If this one is already saved
  // as all present, "All present" changes nothing and Save stays disabled -
  // mark the first student late so there is always something to save.
  if (await save.isDisabled()) {
    await page
      .getByRole("radiogroup")
      .first()
      .getByRole("radio", { name: "late" })
      .click();
  }
  await save.click();
  await expect(page.getByText(/saved/iu).first()).toBeVisible();
});

test("an approver approves leave and the days become excused", async ({
  page,
}) => {
  await login(page, ACCOUNTS.admin);
  await page.goto("/app/leave");
  const pending = page
    .getByRole("row")
    .filter({ has: page.getByRole("button", { name: "Approve" }) })
    .first();
  await pending.getByRole("button", { name: "Approve" }).click();
  await page
    .getByRole("button", { name: "Approve", exact: true })
    .last()
    .click();
  await expect(page.getByText(/marked excused/u)).toBeVisible();
});

test("the accountant records a cash payment and the receipt opens", async ({
  page,
}) => {
  await login(page, ACCOUNTS.accountant);
  const invoices = await page.request.get(
    "/api/v1/fee-invoices?status=pending&pageSize=1"
  );
  const invoice = (
    (await invoices.json()) as { data: { _id: string; totalAmount: number }[] }
  ).data[0];
  expect(invoice).toBeTruthy();
  const csrf =
    (await page.context().cookies()).find((c) => c.name === "fluxlearn_csrf")
      ?.value ?? "";
  const paid = await page.request.post("/api/v1/fee-payments", {
    data: { invoiceId: invoice!._id, amount: 10, method: "cash" },
    headers: { "x-csrf-token": csrf },
  });
  expect(paid.status()).toBe(201);
  // POST /fee-payments answers { payment, invoice }.
  const payment = (
    (await paid.json()) as { data: { payment: { _id: string } } }
  ).data.payment;
  const pdf = await page.request.get(
    `/api/v1/fee-payments/${payment._id}/receipt.pdf`
  );
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
});

test("admin creates a class and a section without picking a teacher", async ({
  page,
}) => {
  await login(page, ACCOUNTS.admin);
  const name = `E2E No Teacher ${String(Date.now()).slice(-6)}`;
  await page.goto("/app/classes", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Add class" }).click();
  const drawer = page.getByRole("dialog");
  await drawer.getByLabel("Name", { exact: true }).fill(name);
  // "No class teacher" is the default and must not block Create class.
  await expect(drawer.getByLabel("Class teacher (optional)")).toHaveValue("");
  await drawer.getByRole("button", { name: "Create class" }).click();
  await expect(page.getByText("Class created.")).toBeVisible();

  const classes = (await (
    await page.request.get("/api/v1/classes?pageSize=100")
  ).json()) as {
    data: { _id: string; name: string }[];
  };
  const classId = classes.data.find((c) => c.name === name)!._id;
  await page.goto(`/app/classes/${classId}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Add section" }).first().click();
  await drawer.getByLabel("Name", { exact: true }).fill("E2E");
  await expect(drawer.getByLabel("Section teacher (optional)")).toHaveValue("");
  await drawer.getByRole("button", { name: "Create section" }).click();
  await expect(page.getByText("Section created.")).toBeVisible();

  // Leave the shared school as it was.
  const csrf =
    (await page.context().cookies()).find((c) => c.name === "fluxlearn_csrf")
      ?.value ?? "";
  const sections = (await (
    await page.request.get(`/api/v1/sections?classId=${classId}&pageSize=100`)
  ).json()) as { data: { _id: string }[] };
  for (const s of sections.data) {
    await page.request.delete(`/api/v1/sections/${s._id}`, {
      headers: { "x-csrf-token": csrf },
    });
  }
  const removed = await page.request.delete(`/api/v1/classes/${classId}`, {
    headers: { "x-csrf-token": csrf },
  });
  expect(removed.status()).toBe(204);
});

test("payroll runs name each payslip's employee", async ({ page }) => {
  await login(page, ACCOUNTS.accountant);
  await page.goto("/app/payroll", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Payroll runs" }).click();
  await expect(
    page.getByRole("columnheader", { name: "Employee" })
  ).toBeVisible();
  await expect(page.getByRole("row").nth(1)).toContainText(
    / · (Teacher|Staff)/u
  );
});
