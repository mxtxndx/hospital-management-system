import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

test("statement exceptions stay local and exclude matched payments", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.addInitScript(() => {
    localStorage.setItem("access_token", "test");
    localStorage.setItem("user", JSON.stringify({role:"ADMIN", name:"Demo"}));
  });
  const writes: string[] = [];
  await page.route("**/api/**", route => {
    if (route.request().method() !== "GET") writes.push(route.request().method());
    return route.fulfill({json:[
      {id:"1", method:"MTN", reference:"OK", amount:"25.00"},
      {id:"2", method:"MTN", reference:"LOW", amount:"19"},
      {id:"3", method:"AIRTEL", reference:"OLD", amount:"90"},
      {id:"4", method:"AIRTEL", reference:null, amount:"-90", reversesId:"3"},
    ]});
  });
  await page.goto("/billing/receipts");
  const entries = page.getByLabel("Statement entries");
  await entries.fill("MTN,OK,25\nMTN,LOW,20\nAIRTEL,OLD,90\nMTN,=EXAMPLE,5");
  await page.getByText("Compare receipts").click();
  await expect(page.getByText("1 matched · 3 exceptions · 4 total")).toBeVisible();
  await page.getByText("Show exceptions only").click();
  await expect(page.getByText(/MTN OK ·/)).toHaveCount(0);
  const pending = page.waitForEvent("download");
  await page.getByText("Download exceptions CSV").click();
  const csv = readFileSync(await (await pending).path(), "utf8");
  expect(csv).toContain("Amount mismatch");
  expect(csv).toContain("Reversed");
  expect(csv).toContain("'=EXAMPLE");
  expect(csv).not.toContain("OK");
  await entries.fill("MTN,OK,1\nMTN,OK,2");
  await page.getByText("Compare receipts").click();
  await expect(page.getByText(/duplicate references/)).toBeVisible();
  await expect(page.getByText("Download exceptions CSV")).toHaveCount(0);
  expect(writes).toEqual([]);
});
