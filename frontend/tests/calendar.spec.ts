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
        json: p.endsWith("/doctors")
          ? [doctor]
          : p.endsWith("/patients")
            ? [patient]
            : slots,
      });
    });
    await page.goto("/appointments");
    await page.getByLabel("Next month").click();
    await page.getByText("Book appointment").click();
    await page.locator("[name=patient]").selectOption("p");
    await page.locator("[name=doctor]").selectOption("d");
    await page.getByText("Save appointment").click();
    await expect(page.locator("time")).toContainText("09:00");
    await page.getByText("Reschedule", { exact: true }).click();
    await page.locator("[name=date]").fill("2030-04-02T12:30");
    await page.getByText("Save appointment").click();
    await expect(page.locator("time")).toContainText("12:30");
    expect(slots[0].date).toBe("2030-04-02T09:30:00.000Z");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  });
