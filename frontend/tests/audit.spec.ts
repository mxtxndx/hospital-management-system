import { test, expect } from "@playwright/test";

test("audit range rejects reversed dates and clears filters", async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem("access_token","test");
    localStorage.setItem("user",JSON.stringify({role:"ADMIN",name:"Demo"}));
  });
  const requests: URL[] = [];
  await page.route("**/api/**",r => {
    requests.push(new URL(r.request().url()));
    return r.fulfill({json:[]});
  });
  await page.goto("/dashboard/audit");
  await expect(page.getByText("No entries")).toBeVisible();
  await page.getByLabel("From date (UTC)").fill("2026-12-18");
  await page.getByLabel("Through date (UTC)").fill("2026-12-17");
  await page.getByText("Search audit log").click();
  await expect(page.getByText(/Choose an end date/)).toBeVisible();
  await page.getByLabel("Through date (UTC)").fill("2026-12-18");
  await page.getByText("Search audit log").click();
  await expect.poll(() => requests.at(-1)?.searchParams.get("from")).toBe("2026-12-18");
  expect(requests.at(-1)?.searchParams.get("through")).toBe("2026-12-18");
  await page.getByText("Clear audit filters").click();
  await expect.poll(() => requests.at(-1)?.search).toBe("");
});
