import { test, expect } from "@playwright/test";

test("occupancy lists available rooms and clears stale beds on refresh", async ({page}) => {
  await page.setViewportSize({width:320,height:850});
  await page.addInitScript(() => {
    localStorage.setItem("access_token","test");
    localStorage.setItem("user",JSON.stringify({role:"ADMIN",name:"Demo"}));
  });
  let occupied = false;
  await page.route("**/api/**",r => r.fulfill({json:[{
    ward:"East", beds:2, available:occupied ? 0 : 1, occupied:occupied ? 1 : 0,
    maintenance:1, occupancyPercent:occupied ? 100 : 0,
    availableBeds:occupied ? [] : [{room:"12",code:"B2"}],
  }]}));
  await page.goto("/dashboard/occupancy");
  await page.getByText("View available beds").click();
  await expect(page.getByText("Room 12 · Bed B2")).toBeVisible();
  await expect(page.getByText("1 under maintenance")).toBeVisible();
  occupied = true;
  await page.getByRole("button",{name:"Refresh occupancy"}).click();
  await expect(page.getByText("0 available · 1 occupied")).toBeVisible();
  await expect(page.getByText("View available beds")).toHaveCount(0);
  await expect(page.getByText(/Bed B2/)).toHaveCount(0);
});
