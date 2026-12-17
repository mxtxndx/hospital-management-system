import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

test("only upcoming confirmed appointments offer a private calendar copy", async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem("access_token", "test");
    localStorage.setItem("user", JSON.stringify({role:"PATIENT",name:"Sample Patient"}));
  });
  const booking = {type:"Appointment",status:"BOOKED",doctor:"Sample Doctor",date:"2099-02-01T10:00:00+03:00"};
  await page.route("**/api/**", r => r.fulfill({json:
    r.request().url().endsWith("/dashboard/portal") ? [
      {...booking,id:"internal-1"},
      {...booking,id:"internal-2",status:"CANCELLED"},
      {...booking,id:"internal-3",date:"2001-01-01T10:00:00Z"},
      {...booking,id:"internal-4",type:"Invoice"},
    ] : [],
  }));
  await page.goto("/dashboard/portal");
  const button = page.getByRole("button",{name:"Download calendar file"});
  await expect(button).toHaveCount(1);
  page.once("dialog", dialog => dialog.accept());
  const pending = page.waitForEvent("download");
  await button.click();
  const file = await pending;
  expect(file.suggestedFilename()).toBe("appointment.ics");
  const contents = readFileSync(await file.path(), "utf8");
  expect(contents).toContain("DTSTART:20990201T070000Z\r\n");
  expect(contents).toContain("CLASS:PRIVATE");
  expect(contents).not.toMatch(/Sample|internal/);
});
