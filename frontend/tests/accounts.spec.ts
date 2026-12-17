import { expect, test } from "@playwright/test";

for (const width of [320, 390, 1366]) {
  test("administrator directory filters " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.addInitScript(() => {
      localStorage.setItem("access_token", "test");
      localStorage.setItem("user", JSON.stringify({ role: "ADMIN", name: "Demo" }));
    });
    const accounts = [
      { id: "1", name: "Alex Demo", email: "a@example.org", role: "DOCTOR", suspended: false },
      { id: "2", name: "Sam Demo", email: "b@example.org", role: "DOCTOR", suspended: true },
      { id: "3", name: "Jo Test", email: "c@example.org", role: "NURSE", suspended: false },
    ];
    const writes: string[] = [];
    await page.route("**/api/**", route => {
      if (route.request().method() !== "GET") writes.push(route.request().method());
      return route.fulfill({ json: accounts });
    });
    await page.goto("/users");
    const search = page.getByLabel("Find by name or email");
    await search.fill("  DEMO ");
    await expect(page.getByText("Showing 2 of 3 accounts")).toBeVisible();
    await page.getByLabel("Filter by role").selectOption("DOCTOR");
    await page.getByLabel("Account status").selectOption("suspended");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(page.locator("tbody")).toContainText("Sam Demo");
    await page.locator(".theme-toggle").click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (process.env.WARDLINE_SHOTS)
      await page.screenshot({path: process.env.WARDLINE_SHOTS + "/staff" + width + ".png",fullPage:true});
    await search.fill("A@EXAMPLE");
    await expect(page.getByText(/No matching accounts/)).toBeVisible();
    await page.getByText("Clear filters", {exact:true}).click();
    await expect(page.locator("tbody tr")).toHaveCount(3);
    await search.fill("A@EXAMPLE");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(page.locator("tbody")).toContainText("Alex Demo");
    expect(writes).toEqual([]);
  });
}
