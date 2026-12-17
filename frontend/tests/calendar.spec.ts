import { test, expect } from "@playwright/test";
for (const width of [1366, 390])
  test("calendar " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.addInitScript(() => {
      localStorage.setItem("access_token", "test");
      localStorage.setItem(
        "user",
        JSON.stringify({ role: "RECEPTIONIST", name: "Test" }),
      );
    });
    const doctor = { id: "d", user: { name: "Test Doctor" } },
      patient = { id: "p", name: "Example", contact: "000" },
      slots: any[] = [];
    await page.route("**/api/**", (route) => {
      const r = route.request(),
        p = new URL(r.url()).pathname;
      if (r.method() === "POST")
        slots.push({
          id: "a",
          date: r.postDataJSON().date,
          doctor,
          patient,
          status: "BOOKED",
        });
      if (r.method() === "PATCH") slots[0].date = r.postDataJSON().date;
      return route.fulfill({
        json: p.endsWith("/patients/p")
          ? patient
          : p.endsWith("/doctors")
            ? [doctor]
            : p.endsWith("/patients")
              ? [patient]
              : slots,
      });
    });
    await page.goto("/appointments");
    const jump = page.getByLabel("Jump to date");
    const today = await jump.inputValue();
    await page.getByLabel("Filter by doctor").selectOption("d");
    await jump.fill("2032-02-29");
    await page.getByRole("button", { name: "Go to date" }).click();
    await expect(page.getByLabel("2032-02-29")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Filter by doctor")).toHaveValue("d");
    await page.getByLabel("Filter by doctor").selectOption("");
    await page.getByRole("button", { name: "Today" }).click();
    await expect(jump).toHaveValue(today);
    await page.getByLabel("Next month").click();
    await page.getByText("Book appointment").click();
    await page.locator("[name=patient]").selectOption("p");
    await page.locator("[name=doctor]").selectOption("d");
    const save = page.getByText("Save appointment");
    await page.context().setOffline(true);
    await expect(save).toBeDisabled();
    await expect(page.getByText(/Offline\./)).toBeVisible();
    await page.locator("#booking-passphrase").fill("synthetic test phrase");
    await page.getByText("Keep encrypted draft").click();
    await expect(page.getByText("Restore draft")).toBeVisible();
    await page.context().setOffline(false);
    await page.reload();
    await page.locator("#booking-passphrase").fill("incorrect passphrase");
    await page.getByText("Restore draft").click();
    await expect(page.getByText(/Draft unavailable/)).toBeVisible();
    await page.locator("#booking-passphrase").fill("synthetic test phrase");
    await page.getByText("Restore draft").click();
    await expect(save).toBeEnabled();
    await expect(page.locator("[name=patient]")).toHaveValue("p");
    await expect(page.locator("[name=doctor]")).toHaveValue("d");
    expect(slots).toHaveLength(0);
    if (width === 390) {
      await page.context().setOffline(true);
      page.once("dialog", (dialog) => dialog.accept());
      await page.getByText("Submit on reconnect").click();
      await page.getByText("Cancel queued submission").click();
      expect(slots).toHaveLength(0);
      page.once("dialog", (dialog) => dialog.accept());
      await page.getByText("Submit on reconnect").click();
      await page.context().setOffline(false);
    } else await save.click();
    await expect(page.locator("time")).toContainText("09:00");
    expect(slots).toHaveLength(1);
    await page.getByText("Reschedule", { exact: true }).click();
    await page.locator("[name=date]").fill("2030-04-02T12:30");
    await page.getByText("Save appointment").click();
    await expect(page.locator("time")).toContainText("12:30");
    expect(slots[0].date).toBe("2030-04-02T09:30:00.000Z");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  });

for (const reason of ["expired", "other tab"]) {
  test("clear calendar on " + reason, async ({ page, context }) => {
    await page.route("**/api/**", (route) => route.fulfill({ json: [] }));
    await page.goto("/login");
    await page.evaluate((reason) => {
      localStorage.setItem("user", JSON.stringify({ role: "RECEPTIONIST" }));
      localStorage.setItem(
        "access_token",
        "a." +
          btoa(
            JSON.stringify({
              exp:
                Math.floor(Date.now() / 1000) +
                (reason === "expired" ? 3 : 300),
            }),
          ) +
          ".c",
      );
    }, reason);
    await page.goto("/appointments");
    await expect(page.getByText("Book appointment")).toBeVisible();
    if (reason === "other tab") {
      const tab = await context.newPage();
      await tab.goto("/login");
      await tab.evaluate(() => {
        localStorage.removeItem("access_token");
        localStorage.removeItem("user");
      });
    }
    await expect(page).toHaveURL(/login$/, { timeout: 8000 });
    expect(
      await page.evaluate(() => localStorage.getItem("access_token")),
    ).toBeNull();
  });
}
