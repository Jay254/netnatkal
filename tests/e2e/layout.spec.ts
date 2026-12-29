import { expect, test, type Page } from "@playwright/test";
import { OWNER, signInTo } from "./people";

const SHOP = ["/", "/signin", "/signup", "/privacy"];
const FARM = ["/farm", "/farm/eggs", "/farm/flock", "/farm/staff", "/farm/settings", "/farm/account"];

/** Nothing sticks out sideways, and the buttons and fields are big enough for a thumb. */
async function check(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator(".app-loader")).toHaveCount(0);
  await expect(page.locator("h1").first()).toBeVisible();
  const found = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: [...document.querySelectorAll<HTMLElement>(".f-btn, .f-input, .f-step, .f-choice, button.cm-cell")].filter((el) => el.offsetHeight > 0 && el.offsetHeight < 56).map((el) => el.outerHTML.slice(0, 80)),
  }));
  expect(found, path).toEqual({ overflow: 0, small: [] });
}

for (const [name, viewport] of [["small phone", { width: 320, height: 640 }], ["computer", { width: 1280, height: 800 }]] as const) {
  test(`pages fit a ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const path of SHOP) await check(page, path);
    await signInTo(page, OWNER);
    for (const path of FARM) await check(page, path);
  });
}
