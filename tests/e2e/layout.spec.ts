import { devices, expect, test, type Page } from "@playwright/test";
import { MANAGER, OWNER, signInTo, WORKER } from "./people";

const SHOP = ["/", "/signin", "/signup", "/privacy"];
const FARM = ["/farm", "/farm/eggs", "/farm/flock", "/farm/health", "/farm/staff", "/farm/settings", "/farm/account",
  "/farm/sell", "/farm/orders", "/farm/sales", "/farm/customers", "/farm/stores", "/farm/buying", "/farm/suppliers", "/farm/expenses", "/farm/reports", "/farm/attendance", "/farm/activity"];

async function check(page: Page, path: string, smallest: number) {
  await page.goto(path);
  await expect(page.locator(".app-loader")).toHaveCount(0);
  await expect(page.locator("h1:visible").first()).toBeVisible();
  await measure(page, path, smallest);
}

/** Nothing sticks out sideways, and the buttons and fields are big enough. */
async function measure(page: Page, what: string, smallest: number) {
  const found = await page.evaluate((min) => ({
    overflow: Math.max(...[document.documentElement, ...document.querySelectorAll("dialog[open]")].map((el) => el.scrollWidth - el.clientWidth)),
    cutOff: [...document.querySelectorAll<HTMLElement>(".bottomnav span")].filter((el) => el.scrollWidth > el.clientWidth || el.getBoundingClientRect().width > el.parentElement!.clientWidth).map((el) => el.textContent),
    small: [...document.querySelectorAll<HTMLElement>(".db-actions .btn, .f-btn, .f-input, .f-step, .f-choice, button.cm-cell")].filter((el) => el.offsetHeight > 0 && el.offsetHeight < min).map((el) => el.outerHTML.slice(0, 80)),
  }), smallest);
  expect(found, what).toEqual({ overflow: 0, cutOff: [], small: [] });
}

/** Opens every kind of form, and closes it with Cancel. */
async function checkForms(page: Page, smallest: number) {
  const FORMS: [string, (string | RegExp)[]][] = [
    ["/farm/eggs", ["Record collection"]], ["/farm/eggs", ["Broken, given or eaten", /Given free/]], ["/farm/eggs", ["Count the store"]],
    ["/farm", [/Record dead birds/]], ["/farm/flock", ["Add a place"]], ["/farm/flock", ["Add a group"]], ["/farm/staff", ["Add staff"]],
    ["/farm/health", ["Medicines", "Add to the library", "Add a time"]], ["/farm/health", ["Batches", "Add a batch"]], ["/farm/settings", ["Change price"]], ["/farm/settings", ["Change details"]],
    ["/farm/customers", ["Add a customer"]], ["/farm/stores", ["Record supplies"]], ["/farm/stores", ["Add to the list"]], ["/farm/buying", ["Order supplies"]],
    ["/farm/suppliers", ["Add a supplier"]], ["/farm/sales", ["Count and close the day"]], ["/farm/expenses", ["Record an expense"]], ["/farm/attendance", ["Correct a day"]],
  ];
  for (const [path, taps] of FORMS) {
    await page.goto(path);
    for (const name of taps) await page.getByRole("button", { name }).or(page.getByRole("tab", { name })).first().click();
    const form = page.getByRole("dialog");
    await expect(form.locator(".f-save")).toBeInViewport();
    await measure(page, `${path} ${taps.join(" ")}`, smallest);
    await form.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(form).toHaveCount(0);
  }
}

const computer = devices["Desktop Chrome"];
for (const [name, size, smallest] of [
  ["small phone", { viewport: { width: 320, height: 640 } }, 56],
  ["computer", { viewport: { width: 1280, height: 800 }, userAgent: computer.userAgent, deviceScaleFactor: 1, isMobile: false, hasTouch: false }, 40],
] as const) {
  test.describe(name, () => {
    test.use(size);
    test("pages fit", async ({ page }) => {
      for (const path of SHOP) await check(page, path, smallest);
      await signInTo(page, OWNER);
      for (const path of FARM) await check(page, path, smallest);
    });
    for (const [role, who] of [["manager", MANAGER], ["worker", WORKER]] as const) {
      test(`the ${role}'s dashboard fits`, async ({ page }) => {
        await signInTo(page, who);
        await check(page, "/farm", smallest);
      });
    }
    test("forms fit", async ({ page }) => {
      await signInTo(page, OWNER);
      await checkForms(page, smallest);
    });
  });
}
