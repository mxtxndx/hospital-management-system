const { test, expect } = require("@playwright/test");
const { randomUUID } = require("node:crypto");
test("live patient export and booking, then administrator registration, booking bed setup, leave and payroll", async ({
  page,
}) => {
  test.setTimeout(120000);
  test.skip(
    !process.env.HMS_E2E,
    "Requires a disposable local hms_test database",
  );
  const url = new URL(process.env.DATABASE_URL);
  expect(url.hostname).toBe("127.0.0.1");
  expect(url.pathname).toBe("/hms_test");
  process.env.JWT_SECRET = randomUUID();
  const { NestFactory } = require("@nestjs/core");
  const { ValidationPipe } = require("@nestjs/common");
  const { AppModule } = require("../../backend/dist/app.module");
  const { PrismaService } = require("../../backend/dist/prisma/prisma.service");
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableCors({ origin: "http://127.0.0.1:5189" });
  await app.listen(0, "127.0.0.1");
  try {
    const base = await app.getUrl();
    const db = app.get(PrismaService);
    const password = randomUUID(),
      passwordHash = await require("bcrypt").hash(password, 4);
    const email = randomUUID() + "@example.org";
    const patient = await db.patient.create({
      data: {
        name: "Portal demo",
        age: 25,
        contact: "000",
        gender: "F",
        account: {
          create: {
            name: "Patient demo",
            role: "PATIENT",
            passwordHash,
            email,
          },
        },
      },
    });
    const doctor = await db.doctor.create({
      data: {
        specialization: "Test",
        user: {
          create: {
            name: "Booking demo",
            role: "DOCTOR",
            passwordHash,
            email: randomUUID() + "@example.org",
          },
        },
      },
    });
    await page.route("**/api/**", async (route) =>
      route.fulfill({
        response: await route.fetch({
          url: route.request().url().replace("http://127.0.0.1:5189/api", base),
        }),
      }),
    );
    const starts = new Date(
      Math.ceil((Date.now() + 2 * 86400000) / 1800000) * 1800000,
    );
    await db.shift.create({
      data: {
        userId: doctor.userId,
        department: "Synthetic",
        starts,
        ends: new Date(+starts + 1800000),
      },
    });
    await db.shift.create({
      data: {
        userId: doctor.userId,
        department: "Synthetic",
        starts: new Date("2099-02-01T07:00:00Z"),
        ends: new Date("2099-02-01T10:00:00Z"),
      },
    });
    await page.goto("/login");
    await page.locator("input[type=email]").fill(email);
    await page.locator("input[type=password]").fill(password);
    await page.locator("button[type=submit]").click();
    await page.locator("[name=doctorId]").selectOption(doctor.id);
    await page.getByText(/Next 30-minute openings/).click();
    await page
      .getByRole("button", { name: "Choose opening" })
      .first()
      .click({ timeout: 8000 });
    await expect(page.locator("[name=date]")).not.toHaveValue("");
    await page.getByRole("button", { name: "Book appointment" }).click();
    await expect(page.getByRole("cell", { name: "BOOKED" })).toBeVisible();
    expect(
      await db.appointment.count({
        where: { patientId: patient.id, doctorId: doctor.id },
      }),
    ).toBe(1);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByLabel("New appointment time").fill("2099-02-01T10:00");
    await page.getByRole("button", { name: "Move appointment" }).click();
    await expect
      .poll(
        async () =>
          await db.appointment.count({
            where: {
              patientId: patient.id,
              date: new Date("2099-02-01T07:00:00Z"),
            },
          }),
      )
      .toBe(1);
    await expect(page.getByLabel("New appointment time")).toHaveValue("");
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Cancel appointment" }).click();
    await expect(page.getByRole("cell", { name: "CANCELLED" })).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByText("Download my details").click();
    const file = await download;
    expect(
      JSON.parse(require("node:fs").readFileSync(await file.path(), "utf8")).id,
    ).toBe(patient.id);
    page.once("dialog", (dialog) => dialog.accept());
    const exportReports = page.waitForEvent("download");
    await page.getByText("Download released reports").click();
    const bundle = JSON.parse(
      require("node:fs").readFileSync(
        await (await exportReports).path(),
        "utf8",
      ),
    );
    expect(bundle.resourceType).toBe("Bundle");
    expect(bundle.entry[0].resource.id).toBe(patient.id);
    await page.getByRole("link", { name: "My contact", exact: true }).click();
    await page.getByRole("button", { name: "Allow SMS reminders" }).click();
    await page.getByRole("button", { name: "Withdraw SMS consent" }).click();
    // Wait for the refreshed contact panel before expanding its history.
    await expect(page.getByText("SMS reminders are currently off.")).toBeVisible();
    await page.getByText("Your last 20 SMS choices").click();
    await expect(page.getByText(/Withdrew consent/)).toBeVisible();
    await expect(page.getByText(/Allowed reminders/)).toBeVisible();
    const adminEmail = randomUUID() + "@example.org";
    await db.user.create({
      data: { name: "Admin", email: adminEmail, passwordHash, role: "ADMIN" },
    });
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.locator("input[type=email]").fill(adminEmail);
    await page.locator("input[type=password]").fill(password);
    await page.locator("button[type=submit]").click();
    await page.getByRole("link", { name: "Patients", exact: true }).click();
    const name = randomUUID();
    await page.locator("[name=name]").fill(name);
    await page.locator("[name=birthDate]").fill("1996-01-01");
    await page.locator("[name=gender]").fill("F");
    await page.locator("[name=contact]").fill("10293");
    await page.getByText("Create", { exact: true }).click();
    await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Appointments", exact: true }).click();
    await page.getByText("Book appointment").click();
    await page.getByPlaceholder("Name or phone").fill(name);
    await page
      .locator("[name=patient]")
      .selectOption({ label: name + " · 10293" });
    await page.locator("[name=doctor]").selectOption(doctor.id);
    await page.locator("[name=date]").fill("2099-02-01T11:00");
    await page.getByRole("button", { name: "Save appointment" }).click();
    await expect(page.getByText(name, { exact: true })).toBeVisible();
    const waitingVisit = await db.visit.create({
      data: {
        doctorId: doctor.id,
        patientId: patient.id,
        status: "WAITING",
        createdAt: new Date(Date.now() - 15 * 60000),
      },
    });
    const closedVisit = await db.visit.create({
      data: { doctorId: doctor.id, patientId: patient.id, status: "CLOSED" },
    });
    await page.getByRole("link", { name: "Visit queue", exact: true }).click();
    await page
      .getByPlaceholder("#ticket, name or bed")
      .fill("#" + waitingVisit.ticket);
    await expect(page.getByText(/Waiting 15 min/)).toBeVisible();
    await page
      .getByPlaceholder("#ticket, name or bed")
      .fill("#" + closedVisit.ticket);
    await expect(page.getByText(/Showing 0 of/)).toBeVisible();
    await page
      .getByRole("combobox", { name: "Visit status" })
      .selectOption("CLOSED");
    await expect(page.getByText(/Showing 1 of/)).toBeVisible();
    await expect(page.getByText(/Checked in/)).toBeVisible();
    await expect(page.getByText(/Waiting [0-9]+ min/)).toHaveCount(0);
    await page.getByRole("link", { name: "Wards and beds" }).click();
    const code = randomUUID();
    await page.locator("[name=ward]").fill("Test");
    await page.locator("[name=room]").fill("Test");
    await page.locator("[name=code]").fill(code);
    await page.getByText("Create", { exact: true }).click();
    await expect(
      page.getByRole("cell", { name: code.toUpperCase() }),
    ).toBeVisible();
    const bedRow = page
      .getByRole("row")
      .filter({ hasText: code.toUpperCase() });
    for (const name of ["Start maintenance", "Return to service"]) {
      page.once("dialog", (dialog) => dialog.accept());
      await bedRow.getByRole("button", { name }).click();
      await expect(bedRow).toContainText(
        name === "Start maintenance" ? "Maintenance" : "Available",
      );
    }
    for (const [section, fields, expected] of [
      [
        "Staff leave",
        {
          category: code,
          starts: "2099-03-01T08:00",
          ends: "2099-03-02T08:00",
        },
        code,
      ],
      [
        "Payroll",
        { period: "2099-03", base: "4500", allowances: "83", deductions: "21" },
        "4562",
      ],
    ]) {
      await page.getByRole("link", { name: section, exact: true }).click();
      await page.locator("[name=userId]").selectOption(doctor.userId);
      for (const [key, value] of Object.entries(fields))
        await page.locator("[name=" + key + "]").fill(value);
      await page.getByText("Create", { exact: true }).click();
      await expect(
        page.getByRole("cell", { name: expected, exact: true }).first(),
      ).toBeVisible();
      if (section === "Staff leave") {
        const leave = page.getByRole("row").filter({ hasText: code });
        const decision = leave.getByLabel("Next status");
        await expect(decision).toHaveValue("");
        await leave.getByRole("button", { name: "Save" }).click();
        expect(await decision.evaluate(el => el.validity.valueMissing)).toBe(true);
        await expect(leave.getByText("SUBMITTED", { exact: true })).toBeVisible();
        await decision.selectOption("REJECTED");
        await leave.getByRole("button", { name: "Save" }).click();
        await expect(leave.getByText("REJECTED", { exact: true })).toBeVisible();
        await expect(decision).toHaveCount(0);
      }
    }
    const payrollFile = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    const payrollCSV = require("node:fs").readFileSync(
      await (await payrollFile).path(),
      "utf8",
    );
    expect(payrollCSV).toContain('"Booking demo"');
    expect(payrollCSV).not.toContain("[object Object]");
    await page.getByRole("link", { name: "Invoices", exact: true }).click();
    await page.locator("select[name=patientId]").selectOption(patient.id);
    await page.getByLabel("Description 1").fill(name);
    await page.getByLabel("Amount 1").fill("10.10");
    await page.getByText("Add item", { exact: true }).click();
    await page.getByLabel("Description 2").fill("Second item");
    await page.getByLabel("Amount 2").fill("0.20");
    await expect(page.getByText("Invoice total 10.30")).toBeVisible();
    await page.getByText("Create", { exact: true }).click();
    const invoice = page
      .getByRole("row")
      .filter({ hasText: name })
      .filter({ hasText: "Line items" });
    await invoice.locator("summary").click();
    await expect(invoice.getByText(/Second item/)).toBeVisible();
    const paymentIds = [];
    await page.route("**/api/billing/*/payment", async (route) => {
      paymentIds.push(route.request().postDataJSON().requestId);
      const response = await route.fetch({
        url: route.request().url().replace("http://127.0.0.1:5189/api", base),
      });
      if (paymentIds.length === 1) return route.abort();
      return route.fulfill({ response });
    });
    await invoice.getByPlaceholder("Payment").fill("2");
    const savePayment = invoice.getByRole("button", {
      name: "Save",
      exact: true,
    });
    await savePayment.click();
    await expect(page.getByText(/Payment not confirmed/)).toBeVisible();
    await savePayment.click();
    await expect(invoice.getByPlaceholder("Payment")).toHaveValue("");
    expect(paymentIds[0]).toBeTruthy();
    expect(paymentIds).toEqual([paymentIds[0], paymentIds[0]]);
    expect(
      (
        await db.payment.findUniqueOrThrow({ where: { id: paymentIds[0] } })
      ).amount.toString(),
    ).toBe("2");
    await page.getByRole("link", { name: "Ward occupancy" }).click();
    await expect(
      page.getByRole("progressbar", { name: "Test occupancy", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Stock outlook" }).click();
    await expect(
      page.getByRole("button", { name: "Export CSV" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Reports", exact: true }).click();
    const reportDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download branch counts" }).click();
    const data = JSON.parse(
      require("node:fs").readFileSync(
        await (await reportDownload).path(),
        "utf8",
      ),
    );
    const reportFile = (branch) => ({
      name: branch + ".json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          ...data,
          branch,
          visits: 2,
          admissions: 1,
          discharges: 0,
        }),
      ),
    });
    const upload = page.getByLabel("Combine branch reports");
    await upload.setInputFiles([reportFile("east"), reportFile("west")]);
    await expect(page.getByText(/Visits 4 · Admissions 2/)).toBeVisible();
    await upload.setInputFiles([reportFile("east"), reportFile("east")]);
    await expect(page.getByText(/Check month, duplicate/)).toBeVisible();
    await page.route("**/api/billing/receipts", (route) =>
      route.fulfill({
        json: [
          { id: "one", reference: "AB", method: "MTN", amount: "1.1" },
          { id: "two", reference: "CD", method: "AIRTEL", amount: "3" },
          { id: "three", reference: "EF", method: "MTN", amount: "4" },
          { id: "four", reversesId: "three", method: "MTN", amount: "-4" },
        ],
      }),
    );
    await page.getByRole("link", { name: "Receipts", exact: true }).click();
    const entries = page.getByLabel("Statement entries");
    await entries.fill("MTN,AB,1.10\nAIRTEL,CD,3.01\nMTN,EF,4\nMTN,GH,5");
    await page.getByText("Compare receipts").click();
    for (const label of [
      "MTN AB · Matched",
      "AIRTEL CD · Amount mismatch",
      "MTN EF · Reversed",
      "MTN GH · Missing receipt",
    ])
      await expect(page.getByText(label)).toBeVisible();
    await entries.fill("MTN,AB,1\nMTN,AB,2");
    await page.getByText("Compare receipts").click();
    await expect(page.getByText(/duplicate references/)).toBeVisible();
    await page.route("**/api/operations/claims", (route) =>
      route.fulfill({
        json: [
          {
            id: "claim",
            status: "APPROVED",
            insurerNet: "12.35",
            invoiceOutstanding: "37.65",
          },
        ],
      }),
    );
    await page
      .getByRole("link", { name: "Insurance claims", exact: true })
      .click();
    const csvDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    const csv = require("node:fs").readFileSync(
      await (await csvDownload).path(),
      "utf8",
    );
    expect(csv).toContain("insurerNet");
    expect(csv).toContain("invoiceOutstanding");
    await page.getByRole("link", { name: "Audit log", exact: true }).click();
    await page
      .getByRole("combobox", { name: "Outcome", exact: true })
      .selectOption("SUCCESS");
    await page.getByText("Search audit log").click();
    await expect(
      page.getByRole("cell", { name: /^SUCCESS / }).first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "Change password" }).click();
    const updated = randomUUID();
    for (const [name, value] of [
      ["current", password],
      ["next", updated],
      ["repeat", updated],
    ])
      await page.locator("#password-change [name=" + name + "]").fill(value);
    await page.getByRole("button", { name: "Update password" }).click();
    await expect(page).toHaveURL(/login$/);
  } finally {
    await app.close();
  }
});
