import { expect, test } from "@playwright/test";

for (const width of [1366, 390, 320]) {
  test("Wardline theme and layout " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.route("**/api/**", (r) => {
      const path = new URL(r.request().url()).pathname;
      const json = path.endsWith("/patients")
        ? [
            {
              id: "demo",
              name: "Example Patient",
              age: 32,
              gender: "F",
              contact: "000",
            },
          ]
        : path.endsWith("/dashboard")
          ? { patients: 128, appointments: 24, doctors: 12, visits: 48 }
          : [];
      return r.fulfill({ json });
    });
    async function inspect(name: string) {
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (process.env.WARDLINE_SHOTS)
        await page.screenshot({
          path: process.env.WARDLINE_SHOTS + "/" + name + width + ".png",
        });
    }

    await page.goto("/login");
    await expect(page.locator(".wordmark")).toBeVisible();
    await page
      .locator(".wordmark")
      .evaluate((img: HTMLImageElement) => img.decode());
    await inspect("login");
    await page.keyboard.press("Tab");
    await expect(page.locator(".theme-toggle")).toBeFocused();
    await page.getByRole("button", { name: "Use dark theme" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator(".wordmark")).toHaveAttribute("src", /reverse/);
    await inspect("night");
    await page.evaluate(() => {
      localStorage.setItem("access_token", "test");
      localStorage.setItem(
        "user",
        JSON.stringify({ role: "RECEPTIONIST", name: "Demo User" }),
      );
    });
    await page.goto("/patients");
    await expect(page.getByText("Example Patient").first()).toBeVisible();
    await inspect("patients");
    await expect(page.locator("table").locator("..")).toHaveCSS(
      "background-color",
      "rgb(13, 41, 58)",
    );
    await page.goto("/");
    await expect(page.locator(".metric").first()).toBeVisible();
    await inspect("overview");
    await page.goto("/appointments");
    await expect(page.locator(".month button").first()).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await inspect("calendar");
    await page.getByRole("button", { name: "Use light theme" }).click();
    await page
      .locator("html")
      .evaluate((el) => (el.dataset.transparency = "reduced"));
    await expect(page.locator("header")).toHaveCSS("backdrop-filter", "none");
    await inspect("day");
    expect(
      await page
        .locator(".month button")
        .evaluateAll((days) =>
          days.every((day) => day.clientWidth >= 44 && day.clientHeight >= 44),
        ),
    ).toBeTruthy();
  });
}
