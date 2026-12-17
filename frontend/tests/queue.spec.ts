import { test, expect } from "@playwright/test";

for (const width of [320, 1366]) {
  test("visible queue wait summary " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.clock.setFixedTime(new Date("2030-01-01T10:00:00Z"));
    await page.addInitScript(() => {
      localStorage.setItem("access_token", "test");
      localStorage.setItem("user", JSON.stringify({ role: "NURSE", name: "Demo" }));
    });
    const visits = ["Lee", "Alex", "Lee"].map((name, i) => ({
      id: String(i), ticket: i + 1, patient: { name: "Example " + i },
      doctor: { user: { name } }, status: i === 2 ? "CLOSED" : "WAITING",
      createdAt: ["09:50", "09:15", "08:00"][i].replace(/^/, "2030-01-01T") + ":00Z",
    }));
    await page.route("**/api/**", r => r.fulfill({ json: visits }));
    await page.goto("/visits");
    const summary = page.getByText(/Showing .* visits/);
    await expect(summary).toContainText("2 waiting · Longest wait 45 min");
    await page.getByLabel("Clinician name").selectOption("Lee");
    await expect(summary).toContainText("1 waiting · Longest wait 10 min");
    await page.getByLabel("Search visits").fill("#2");
    await expect(summary).toHaveText("Showing 0 of 3 visits");
    await page.getByText("Reset filters").click();
    await expect(summary).toContainText("2 waiting · Longest wait 45 min");
    await page.getByLabel("Visit status").selectOption("CLOSED");
    await expect(summary).toHaveText("Showing 1 of 3 visits");
  });
}
