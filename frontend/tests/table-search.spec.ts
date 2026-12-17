import { test, expect } from "@playwright/test";

for (const path of ["billing/receipts", "medical-records", "visits/beds",
  "operations/claims", "dashboard/reports", "dashboard/forecast"]) {
  test("search loaded rows on " + path, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 850 });
    await page.addInitScript(role => {
      localStorage.setItem("access_token", "test");
      localStorage.setItem("user", JSON.stringify({role, name: "Demo"}));
    }, path === "dashboard/reports" ? "PATIENT" : "ADMIN");
    const rows = ["East", "West"].map(name => ({
      id: "internal-" + name, name, attachments: [], amendments: [],
    }));
    await page.route("**/api/**", r => r.fulfill({
      json: new URL(r.request().url()).pathname === "/api/" + path ? rows : [],
    }));
    await page.goto("/" + path);
    const input = page.getByLabel("Search loaded rows");
    await input.fill(" EAST ");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(page.locator("tbody")).toContainText("East");
    await input.fill("internal-");
    await expect(page.getByText(/No matching rows/)).toBeVisible();
    await page.getByRole("button", {name:"Clear search"}).click();
    await expect(page.locator("tbody tr")).toHaveCount(2);
  });
}
