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
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  }
});

test("wrong password is explained", async ({ page }) => {
  await signIn(page, { ...WORKER, password: "not-this-one" });
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("That email, phone or password is not right");
});

test("each role sees only its own pages and money", async ({ browser }) => {
  for (const [who, links, money] of [[WORKER, ["Dashboard", "Eggs", "Flock", "Orders"], false], [MANAGER, ["Dashboard", "Eggs", "Flock", "Sell"], true], [OWNER, ["Dashboard", "Eggs", "Flock", "Sell"], true]] as const) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await signInTo(page, who);
    await expect(nav(page).getByRole("link")).toHaveText([...links]);
    await expect(page.getByText("6,000")).toBeVisible();
    if (money) await expect(page.locator(".fa-task").filter({ has: page.locator(".fa-task-title", { hasText: "Egg price" }) })).toContainText(/KES\s\d+ a tray. One egg is KES\s14/);
    // Each role has its own dashboard.
    const figures = page.locator(".db-stat-label");
    if (who === OWNER) {
      await expect(figures).toContainText(["Birds", "Eggs in the store", "Staff", "Total revenue"]);
      for (const name of ["Money in and money spent", "Latest transactions", "Eggs collected and sold", "Needs attention", "Today"]) await expect(page.getByRole("region", { name, exact: true })).toBeVisible();
    } else if (who === MANAGER) {
      await expect(figures).toContainText(["Sold today", "Cash box", "Free to sell", "Birds"]);
      for (const name of ["Eggs collected and sold", "Sales today", "Needs attention", "My day", "Today"]) await expect(page.getByRole("region", { name, exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Sell eggs" })).toBeVisible();
    } else {
      for (const name of ["My day", "To do now", "Eggs collected", "Latest entries"]) await expect(page.getByRole("region", { name, exact: true })).toBeVisible();
      await expect(page.getByText("Team at work")).toHaveCount(0);
      await expect(page.getByText("Checking…")).toHaveCount(0);
      await expect(page.getByText(/KES/)).toHaveCount(0);
    }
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
  await expect(page.getByRole("heading", { name: /Good (morning|afternoon|evening)/ })).toBeVisible();

  // Business details
  await more(page, "Settings");
  await page.getByRole("button", { name: "Change details" }).click();
  await page.getByLabel("Phone", { exact: true }).fill("12");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Enter a Kenyan mobile number, like 0712 345 678")).toBeVisible();
  await page.getByLabel("Phone", { exact: true }).fill("+254 722 000 111");
  await page.getByLabel("Location", { exact: true }).fill("Chematich, near Kitale");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByRole("region", { name: "Business details" })).toContainText("0722000111");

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
  await sheet(page).getByLabel("Temporary password").fill("first-password");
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
  await expect(entry.getByText("Cancelled: Olive Owner · Counted twice")).toBeVisible();
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await expect(card.getByText(/^50 birds/)).toBeVisible();

  // Disabled: the worker can't get back in.
  await more(page, "Staff");
  await person.click();
  await sheet(page).getByRole("button", { name: "Disable account" }).click();
  await sheet(page).getByRole("button", { name: "Disable", exact: true }).click();
  await expect(page.getByRole("row").filter({ has: person })).toContainText("Disabled");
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

test("a worker starts the day and records supplies from the dashboard, and the manager sees it", async ({ page, browser }) => {
  await signInTo(page, WORKER);
  const mine = page.getByRole("region", { name: "My day" });
  await mine.getByRole("button", { name: "Start work" }).click();
  await expect(mine).toContainText("at work");
  await page.getByRole("button", { name: "Record supplies" }).click();
  await expect(sheet(page).getByText("Received")).toHaveCount(0);
  await sheet(page).getByRole("button", { name: "Cancel", exact: true }).click();
  const manager = await (await browser.newContext()).newPage();
  await signInTo(manager, MANAGER);
  await expect(manager.getByRole("region", { name: "Today", exact: true })).toContainText("At work: Demo Worker since");
  await manager.context().close();
});

test("signing in opens the page they wanted, if it is theirs", async ({ page }) => {
  const enter = async (who: { phone: string; password: string }) => {
    await page.getByLabel("Phone number").fill(` ${who.phone} `);
    await page.getByLabel("PIN or password").fill(who.password);
    await page.getByRole("button", { name: "Sign in to your account" }).click();
  };
  await page.goto("/farm/health");
  await enter(WORKER);
  await expect(page).toHaveURL(/\/farm\/health$/);
  // Signed out on purpose: whoever is next starts at their own dashboard.
  await more(page, "My account");
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await page.locator(".swal2-confirm").click();
  await expect(page).toHaveURL(/\/login\?next=%2Ffarm$/);
  for (const next of ["/farm/reports", "https://example.com", "//example.com"]) {
    await page.goto(`/farm/login?next=${encodeURIComponent(next)}`);
    await enter(WORKER);
    await expect(page).toHaveURL(/localhost:\d+\/farm$/);
    await expect(page.getByText(/^Good (morning|afternoon|evening), /)).toBeVisible();
    await page.context().clearCookies();
  }
});

test("sign out", async ({ page }) => {
  await signInTo(page, WORKER);
  await more(page, "My account");
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await page.locator(".swal2-confirm").click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.goto("/farm/flock");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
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

test("a page opened before opens at once, but never for the next person", async ({ page }) => {
  await signInTo(page, MANAGER);
  await page.goto("/farm/flock");
  const birds = page.getByRole("button", { name: /^Group B cages: Right side, row 2/ });
  await expect(birds).toBeVisible();
  await more(page, "My account");
  await expect(page.getByRole("rowheader", { name: "Phone" })).toBeVisible();
  // From here the farm's server never answers about the flock.
  await page.route("**/api/farm/flock", () => undefined);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Flock" }).click();
  await expect(birds).toBeVisible();
  await more(page, "My account");
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await page.locator(".swal2-confirm").click();
  await page.getByLabel("Phone number").fill(WORKER.phone);
  await page.getByLabel("PIN or password").fill(WORKER.password);
  await page.getByRole("button", { name: "Sign in to your account" }).click();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Flock" }).click();
  await expect(page).toHaveURL(/\/farm\/flock$/);
  await expect(page.getByText("Still loading…")).toBeVisible();
  await expect(birds).toHaveCount(0);
});
