import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { MANAGER, OWNER, signIn, signInTo, WORKER } from "./people";

const sheet = (page: Page) => page.getByRole("dialog");
const nav = (page: Page) => page.locator("nav.bottomnav");
const more = async (page: Page, name: string) => {
  await nav(page).getByRole("button", { name: "More" }).click();
  await page.locator(".nav-drawer").getByRole("link", { name }).click();
};

test("visitors only reach the staff sign-in", async ({ page }) => {
  for (const path of ["/farm", "/farm/staff", "/farm/settings", "/farm/flock", "/farm/eggs", "/login", "/farm/nothing-here"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Staff sign in" })).toBeVisible();
  }
});

test("wrong password is explained", async ({ page }) => {
  await signIn(page, { ...WORKER, password: "not-this-one" });
  await expect(page.locator(".lg-error")).toHaveText("That email, phone or password is not right");
});

test("each role sees only its own pages and money", async ({ browser }) => {
  for (const [who, links, money] of [[WORKER, ["Dashboard", "Eggs", "Flock", "Orders"], false], [MANAGER, ["Dashboard", "Eggs", "Flock", "Sell"], true], [OWNER, ["Dashboard", "Eggs", "Flock", "Sell"], true]] as const) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await signInTo(page, who);
    await expect(nav(page).getByRole("link")).toHaveText([...links]);
    await expect(page.getByText("6,000")).toBeVisible();
    if (money) await expect(page.locator(".pg-stat").filter({ hasText: "Egg price" })).toContainText(/KES\s\d+a tray. One egg is KES\s14/);
    else await expect(page.getByText(/KES/)).toHaveCount(0);
    if (who !== OWNER) {
      const refused = ["/farm/staff", "/farm/settings", "/farm/activity", ...(who === WORKER ? ["/farm/sell", "/farm/sales", "/farm/customers", "/farm/buying", "/farm/suppliers", "/farm/expenses", "/farm/close", "/farm/reports"] : [])];
      for (const path of refused) {
        await page.goto(path);
        await expect(page).toHaveURL(/\/farm$/);
      }
    }
    await context.close();
  }
});

test("the owner sets up the farm; a new worker records deaths; the owner cancels them", async ({ page, browser }) => {
  await signInTo(page, OWNER);
  await expect(page.getByText("Demo data is loaded.")).toBeVisible();

  // Business details and price
  await more(page, "Settings");
  await page.getByRole("button", { name: "Change details" }).click();
  await page.getByLabel("Phone customers can call").fill("12");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Enter a Kenyan mobile number, like 0712 345 678")).toBeVisible();
  await page.getByLabel("Phone customers can call").fill("+254 722 000 111");
  await page.getByLabel("Where the farm is").fill("Chematich, near Kitale");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByRole("region", { name: "Business details" })).toContainText("0722000111");
  await page.getByRole("button", { name: "Change price" }).click();
  await page.getByRole("button", { name: "One tray (30 eggs): 10 more" }).click();
  await expect(page.getByLabel("One tray (30 eggs)", { exact: true })).toHaveValue("430");
  await page.getByRole("button", { name: "Save price" }).click();
  await expect(page.getByLabel("Latest changes").getByText("Set the egg price: KES 430 a tray, KES 14 an egg").first()).toBeVisible();

  // A pen, a group and a head count
  await nav(page).getByRole("link", { name: "Flock" }).click();
  await page.getByRole("button", { name: "Add a place" }).click();
  await sheet(page).getByText("Floor pen", { exact: true }).click();
  await sheet(page).getByLabel("Name").fill("Back pen");
  await sheet(page).getByRole("button", { name: "Add" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Add a group" }).click();
  await sheet(page).getByLabel("Name").fill("New hens");
  await sheet(page).getByRole("button", { name: "Add group" }).click();
  const card = page.getByRole("region", { name: "New hens" });
  await card.getByRole("button", { name: "Record" }).click();
  await sheet(page).getByRole("button", { name: "Head count" }).click();
  await sheet(page).getByRole("combobox", { name: "Where?" }).selectOption({ label: "Back pen" });
  await sheet(page).getByRole("button", { name: "Save" }).click();
  await expect(sheet(page).getByText("Enter the number of birds")).toBeVisible();
  await sheet(page).getByLabel("How many are there now?", { exact: true }).fill("50");
  await sheet(page).getByRole("button", { name: "Save" }).click();
  await expect(card.getByText(/^50 birds/)).toBeVisible();

  // A worker, who has to choose their own password first
  const person = page.getByRole("button", { name: /Wanjiru Test/ });
  await more(page, "Staff");
  await page.getByRole("button", { name: "Add staff" }).click();
  await sheet(page).getByLabel("Name").fill("Wanjiru Test");
  await sheet(page).getByText("Farm worker").click();
  await sheet(page).getByLabel("Phone").fill("0711 000 009");
  await sheet(page).getByLabel("First password").fill("first-password");
  await sheet(page).getByRole("button", { name: "Add staff" }).click();
  await expect(person).toBeVisible();

  const phone = await (await browser.newContext()).newPage();
  await signIn(phone, { phone: "0711000009", password: "first-password" });
  await phone.getByLabel("Password you were given").fill("first-password");
  await phone.getByLabel("New password", { exact: true }).fill("my-own-password");
  await phone.getByRole("button", { name: "Change password" }).click();
  await expect(phone.getByText(/, Wanjiru$/)).toBeVisible();

  await phone.getByRole("button", { name: "Record dead birds" }).click();
  await sheet(phone).getByText("New hens").click();
  await sheet(phone).getByRole("radio", { name: "Back pen, 50 birds" }).check();
  await sheet(phone).getByLabel("How many died?", { exact: true }).fill("51");
  await sheet(phone).getByRole("button", { name: "Save" }).click();
  await expect(sheet(phone).getByText(/The record shows only 50 birds there/)).toBeVisible();
  await sheet(phone).getByLabel("How many died?", { exact: true }).fill("2");

  // The entry reaches the server, but the answer gets lost on the way back.
  await phone.route("**/api/farm/flock/events", async (route) => { await route.fetch(); await route.abort(); }, { times: 1 });
  await sheet(phone).getByRole("button", { name: "Save" }).click();
  await expect(sheet(phone).getByRole("alert")).toContainText("No connection to the farm server");
  await sheet(phone).getByRole("button", { name: "Save" }).click();
  await expect(sheet(phone)).toHaveCount(0);
  await expect(phone.getByRole("region", { name: "Birds" }).getByRole("link", { name: /New hens/ })).toContainText("48");
  await phone.context().close();

  await nav(page).getByRole("link", { name: "Flock" }).click();
  await expect(card.getByText(/^48 birds/)).toBeVisible();
  await card.getByRole("button", { name: "History" }).click();
  const entry = sheet(page).getByRole("listitem").filter({ hasText: "2 birds died" });
  await entry.getByRole("button", { name: "Entered by mistake?" }).click();
  await entry.getByLabel("Why cancel this entry?").fill("Counted twice");
  await entry.getByRole("button", { name: "Cancel entry" }).click();
  await expect(entry.getByText("Cancelled by Olive Owner: Counted twice")).toBeVisible();
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await expect(card.getByText(/^50 birds/)).toBeVisible();

  // Turned off: the worker can't get back in.
  await more(page, "Staff");
  await person.click();
  await sheet(page).getByRole("button", { name: "Turn account off" }).click();
  await sheet(page).getByRole("button", { name: "Turn off", exact: true }).click();
  await expect(page.getByRole("row").filter({ has: person })).toContainText("Turned off");
});

test("a lost connection doesn't look like being signed out", async ({ page }) => {
  await signInTo(page, WORKER);
  await page.route("**/api/farm/**", (route) => route.abort());
  await page.reload();
  await expect(page.getByText("No connection to the farm server.")).toBeVisible();
  await page.unroute("**/api/farm/**");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(/^Good (morning|afternoon|evening), /)).toBeVisible();
});

test("sign out", async ({ page }) => {
  await signInTo(page, WORKER);
  await more(page, "My account");
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await page.locator(".swal2-confirm").click();
  await expect(page.getByRole("heading", { name: "Staff sign in" })).toBeVisible();
  await page.goto("/farm/flock");
  await expect(page.getByRole("heading", { name: "Staff sign in" })).toBeVisible();
});

test("tapping a cage row records something there, and shows what is left", async ({ page }) => {
  await signInTo(page, MANAGER);
  await page.goto("/farm/flock");
  const row = page.getByRole("button", { name: /^Group B cages: Right side, row 2, 125 birds/ });
  await row.click();
  await sheet(page).getByRole("button", { name: "Birds died" }).click();
  await expect(sheet(page).getByRole("radio", { name: /^Group B cages: Right side, row 2/ })).toBeChecked();
  await sheet(page).getByLabel("How many died?", { exact: true }).fill("1");
  await expect(sheet(page).getByText("125 here now. 124 left after this.")).toBeVisible();
  await sheet(page).getByRole("button", { name: "Save: 1 died" }).click();
  await expect(page.getByRole("button", { name: /^Group B cages: Right side, row 2, 124 birds/ })).toBeVisible();
});

test("the owner downloads the Excel report; the manager gets the simple spreadsheet", async ({ page, browser }) => {
  await signInTo(page, OWNER);
  await page.goto("/farm/reports");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Excel report" }).click()]);
  expect(file.suggestedFilename()).toMatch(/^Netnat_Kal_Farm_Report_\d{4}-\d\d-\d\d_to_\d{4}-\d\d-\d\d\.xlsx$/);
  expect((await readFile(await file.path())).subarray(0, 2).toString()).toBe("PK");
  await expect(page.getByRole("button", { name: "Excel report" })).toBeEnabled();

  const context = await browser.newContext();
  const other = await context.newPage();
  await signInTo(other, MANAGER);
  await other.goto("/farm/reports");
  await expect(other.getByRole("button", { name: "Spreadsheet" })).toBeVisible();
  await expect(other.getByRole("button", { name: "Excel report" })).toHaveCount(0);
  await context.close();
});
