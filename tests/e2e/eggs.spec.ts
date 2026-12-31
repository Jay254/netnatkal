import { expect, test, type Page } from "@playwright/test";
import { DEMO_CUSTOMER, DEMO_PIN } from "../../src/server/modules/demo/people";
import { MANAGER, OWNER, signInTo, WORKER } from "./people";

const sheet = (page: Page) => page.getByRole("dialog");
const panel = (page: Page) => page.getByRole("region", { name: "Eggs" });
const record = (page: Page) => page.getByRole("region", { name: "Egg record" });
const total = (page: Page) => record(page).locator(".total");
/** Opens a day in the table: 0 is today. */
const openDay = (page: Page, ago: number) => page.locator(".et-day").nth(ago).click();
/** Trays, and eggs of a tray that isn't full: that field opens on request. */
const eggs = async (page: Page, trays: string, loose: string) => {
  const part = sheet(page).getByRole("button", { name: "One tray isn't full" });
  if (loose && await part.isVisible()) await part.click();
  await sheet(page).getByLabel(/^(Full trays|Trays)$/).fill(trays);
  if (loose) await sheet(page).getByLabel("Eggs in a part tray", { exact: true }).fill(loose);
};

// The demo farm starts today with 143 trays + 19 eggs, and a gift waiting for approval.
test.describe.configure({ mode: "serial" });

test("a worker records a collection and a gift", async ({ page }) => {
  await signInTo(page, WORKER);
  await page.goto("/farm/eggs");
  await expect(panel(page).locator(".es-trays")).toHaveText("143 trays + 19 eggs");
  await expect(page.getByRole("button", { name: "Count the store" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Gifts to approve" })).toHaveCount(0);

  // Collecting, with the answer lost on the way back: sent twice, counted once.
  await page.getByRole("button", { name: "Record collection" }).click();
  await sheet(page).getByRole("button", { name: "Add a note" }).click(); // scrolls the empty field out of sight
  await sheet(page).getByRole("button", { name: "Save" }).click();
  await expect(sheet(page).locator(".f-error")).toBeInViewport();
  // An impossible number has to be confirmed.
  await eggs(page, "260", "0");
  await sheet(page).getByRole("button", { name: "Save 260 trays" }).click();
  await expect(sheet(page).getByRole("alert")).toContainText("more eggs today than you have laying hens");
  await eggs(page, "26", "4");
  await sheet(page).getByLabel("Broken eggs", { exact: true }).fill("5");
  await page.route("**/api/farm/eggs/collections", async (route) => { await route.fetch(); await route.abort(); }, { times: 1 });
  await sheet(page).getByRole("button", { name: "Save 26 trays + 4 eggs" }).click();
  await expect(sheet(page).getByRole("alert")).toContainText("No connection to the farm server");
  await sheet(page).getByRole("button", { name: "Save 26 trays + 4 eggs" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(panel(page).locator(".es-trays")).toHaveText("169 trays + 23 eggs");
  await expect(panel(page).getByRole("listitem").filter({ hasText: "Collected today" })).toContainText("5 broken");

  // Once a day: nothing asks for it any more, and the form says why it can't be saved again.
  await expect(panel(page).getByRole("button", { name: "Record today's eggs" })).toHaveCount(0);
  await page.getByRole("button", { name: "Record collection" }).click();
  await expect(sheet(page).getByText(/are already recorded: 26 trays \+ 4 eggs/)).toBeVisible();
  await expect(sheet(page).getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await sheet(page).getByRole("button", { name: "Close" }).click();

  // A gift, and more eggs than there are
  await page.getByRole("button", { name: "Broken, given or eaten" }).click();
  await sheet(page).getByRole("button", { name: /Given free/ }).click();
  await eggs(page, "999", "");
  await sheet(page).getByLabel("Who got them?").fill("Mama Test");
  await sheet(page).getByText("Friend", { exact: true }).click();
  await sheet(page).getByRole("button", { name: "Save 999 trays" }).click();
  await expect(sheet(page).getByRole("alert")).toBeVisible();
  await expect(sheet(page).getByLabel(/Record it anyway/)).toHaveCount(0);
  await eggs(page, "1", "");
  await sheet(page).getByRole("button", { name: "Save 1 tray" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(panel(page).locator(".es-trays")).toHaveText("168 trays + 23 eggs");

  await page.goto("/farm/eggs");
  await openDay(page, 0);
  await expect(total(page)).toContainText(/168\s*23 eggs/);
  await expect(record(page).getByRole("row").filter({ hasText: "Given free to Mama Test" })).toContainText("Waiting for approval");
  await expect(page.getByText(/KES/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Entered by mistake?" })).toHaveCount(0);
  await openDay(page, 1);
  await expect(page.getByRole("heading", { name: "Yesterday" })).toBeVisible();
  await expect(total(page)).toContainText(/143\s*19 eggs/);
});

test("the manager answers gifts and counts the store", async ({ page }) => {
  await signInTo(page, MANAGER);
  const asks = page.getByRole("region", { name: "Gifts to approve" });
  await expect(asks.getByRole("listitem").filter({ hasText: "Mama Test" })).toContainText("KES 420");
  await asks.getByRole("listitem").filter({ hasText: "Mama Test" }).getByRole("button", { name: "Approve", exact: true }).click();
  await expect(asks.getByText("Mama Test")).toHaveCount(0);
  await asks.getByRole("button", { name: "Not approved" }).click();
  await asks.getByLabel("Why not?").fill("Nobody asked");
  await asks.getByRole("button", { name: "Not approved" }).click();
  await expect(asks).toHaveCount(0);
  await page.getByRole("button", { name: "Count the store" }).click();
  await eggs(page, "168", "20");
  await sheet(page).getByRole("button", { name: "Compare with the record" }).click();
  await expect(sheet(page).getByText("3 eggs fewer")).toBeVisible();
  await sheet(page).getByRole("button", { name: "Save this count" }).click();
  await expect(sheet(page).locator(".f-error")).toBeVisible();
  await sheet(page).getByLabel("What do you think happened?").fill("Cracked ones thrown away");
  await sheet(page).getByRole("button", { name: "Save this count" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await page.goto("/farm/eggs");
  await expect(panel(page).locator(".es-trays")).toHaveText("168 trays + 20 eggs");
});

test("only the owner can go below zero, with a reason, and cancels it", async ({ page }) => {
  await signInTo(page, OWNER);
  await page.goto("/farm/eggs");
  await page.getByRole("button", { name: "Broken, given or eaten" }).click();
  await sheet(page).getByRole("button", { name: /Home use/ }).click();
  await eggs(page, "200", "");
  await sheet(page).getByText("Eaten at home").click();
  await sheet(page).getByRole("button", { name: "Save 200 trays" }).click();
  await sheet(page).getByLabel(/Record it anyway/).fill("Collection not entered yet");
  await sheet(page).getByRole("button", { name: "Save 200 trays" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(panel(page).getByText("below zero.")).toBeVisible();
  await openDay(page, 0);
  const entry = record(page).getByRole("row").filter({ hasText: "Collection not entered yet" });
  await entry.getByRole("button", { name: "Entered by mistake?" }).click();
  await entry.getByLabel("Why cancel this entry?").fill("Only a test");
  await entry.getByRole("button", { name: "Cancel entry" }).click();
  await expect(entry.getByText("Cancelled by Olive Owner: Only a test")).toBeVisible();
  await expect(total(page)).toContainText(/168\s*20 eggs/);
});

const shillings = (text: string) => Number(text.replace(/\D/g, ""));

test("the manager sells at the farm, and the owner gives the money back", async ({ page, browser }) => {
  await signInTo(page, MANAGER);
  await page.goto("/farm/sell");
  const till = page.getByRole("region", { name: "Payment" });
  await page.getByRole("button", { name: "Add 1 tray" }).click();
  await page.getByRole("button", { name: "Add 1 tray" }).click();
  await page.getByRole("button", { name: "Add 1 egg" }).click();
  await expect(page.getByLabel("Trays", { exact: true })).toHaveValue("2");
  const total = shillings(await till.locator(".sl-total b").innerText());
  expect(total).toBeGreaterThan(800);
  await till.getByLabel("Cash they gave you", { exact: true }).fill(String(total + 60));
  await expect(till.getByText("Change to give back: KES 60")).toBeVisible();

  // Paid by M-Pesa after all: the code is needed.
  await till.getByText("M-Pesa", { exact: true }).click();
  await till.getByRole("button", { name: /^Take KES/ }).click();
  await expect(till.locator(".f-error")).toBeVisible();
  await till.getByLabel("M-Pesa code").fill("tlt4xk81qp");
  await page.route("**/api/farm/sales", async (route) => { await route.fetch(); await route.abort(); }, { times: 1 });
  await till.getByRole("button", { name: /^Take KES/ }).click();
  await expect(till.getByRole("alert")).toContainText("No connection to the farm server");
  await till.getByRole("button", { name: /^Take KES/ }).click();
  await expect(sheet(page).getByText(/2 trays \+ 1 egg to Walk-in customer. Invoice NAT-/)).toBeVisible();
  await sheet(page).getByRole("link", { name: /invoice/ }).click();
  await expect(page.getByRole("article", { name: /Invoice NAT-/ })).toContainText("TLT4XK81QP");
  await expect(page.getByRole("link", { name: "Send on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\//);
  await expect(page.getByRole("button", { name: /Cancel this sale/ })).toHaveCount(0);

  const owner = await (await browser.newContext()).newPage();
  await signInTo(owner, OWNER);
  await owner.goto("/farm/eggs");
  await expect(panel(owner).locator(".es-trays")).toHaveText("166 trays + 19 eggs");
  await owner.goto("/farm/sales");
  await owner.getByRole("listitem").filter({ hasText: "TLT4XK81QP" }).getByRole("button", { name: "It is there" }).click();
  await expect(owner.getByText("M-Pesa codes to check")).toHaveCount(0);
  await owner.goto(new URL(page.url()).pathname);
  await owner.getByRole("button", { name: /Cancel this sale/ }).click();
  await sheet(owner).getByText("Yes", { exact: true }).click();
  await sheet(owner).getByLabel("Why?").fill("Brought back");
  await sheet(owner).getByRole("button", { name: /^Give back KES/ }).click();
  await expect(owner.getByRole("article")).toContainText("Cancelled");
  await owner.goto("/farm/eggs");
  await expect(panel(owner).locator(".es-trays")).toHaveText("168 trays + 20 eggs");
  await owner.context().close();
});

test("a customer orders and pays; staff check, pack and hand over", async ({ page, browser }) => {
  await page.goto("/login?next=/%23order");
  await page.getByLabel("Phone number").fill(DEMO_CUSTOMER.phone);
  await page.getByLabel("PIN or password").fill(DEMO_PIN);
  await page.getByRole("button", { name: "Sign in to your account" }).click();
  await page.getByRole("button", { name: "How many trays?: 1 more" }).click();
  await page.getByRole("radio", { name: "M-Pesa now" }).check();
  await page.getByRole("button", { name: "Order and pay" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for your payment" })).toBeVisible();
  await expect(page.getByTestId("till")).toContainText("123456");
  await expect(page.getByTestId("time-left")).toHaveText(/^14:\d\d$/);
  await page.getByLabel("M-Pesa code").fill("TLT5AB12CD");
  await page.getByRole("button", { name: "I have paid" }).click();
  await expect(page.getByRole("heading", { name: "We are checking your payment" })).toBeVisible();

  const worker = await (await browser.newContext()).newPage();
  await signInTo(worker, WORKER);
  await worker.goto("/farm/orders");
  await expect(worker.getByText("Nothing to pack.")).toBeVisible(); // not paid as far as the worker may know

  const manager = await (await browser.newContext()).newPage();
  await signInTo(manager, MANAGER);
  await expect(manager.getByText("Online payments to check")).toBeVisible();
  await manager.goto("/farm/orders");
  await manager.getByRole("button", { name: "Check payment" }).click();
  await expect(sheet(manager).getByLabel("M-Pesa code")).toHaveValue("TLT5AB12CD");
  await sheet(manager).getByRole("button", { name: "I found it: it is paid" }).click();
  await expect(manager.getByRole("button", { name: "Packed" })).toBeVisible();
  await manager.context().close();

  await worker.reload();
  await worker.getByRole("button", { name: "Packed" }).click();
  await expect(worker.getByRole("region", { name: "Ready to collect" })).toContainText("2 trays");
  await expect(worker.getByText(/KES|TLT5AB12CD/)).toHaveCount(0);
  await worker.getByRole("button", { name: "Hand over" }).click();
  await expect(worker.getByRole("region", { name: "Collected today" })).toContainText("2 trays");
  await worker.goto("/farm/eggs");
  await expect(panel(worker).locator(".es-trays")).toHaveText("166 trays + 20 eggs");
  await worker.context().close();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Collected" })).toBeVisible();
  await expect(page.getByRole("article", { name: /Invoice NAT-/ })).toContainText("TLT5AB12CD");
});

test("supplies are ordered, received and paid once; the cash box is counted", async ({ page }) => {
  await signInTo(page, MANAGER);
  await page.goto("/farm/suppliers");
  await page.getByRole("button", { name: "Add a supplier" }).click();
  await sheet(page).getByLabel("Name").fill("Kitale Feeds");
  await sheet(page).getByRole("button", { name: "Save supplier" }).click();
  await expect(page.getByRole("button", { name: "Kitale Feeds" })).toBeVisible();

  await page.goto("/farm/buying");
  await page.getByRole("button", { name: "Order supplies" }).click();
  await sheet(page).getByLabel("From which supplier?").selectOption({ label: "Kitale Feeds" });
  await sheet(page).getByRole("button", { name: /^Save order/ }).click();
  await expect(sheet(page).locator(".f-error")).toBeVisible();
  await sheet(page).getByLabel("What?", { exact: true }).selectOption({ label: "Layers mash (demo) (kg)" });
  await sheet(page).getByLabel("How much?", { exact: true }).fill("100");
  await sheet(page).getByLabel("Cost of all of it", { exact: true }).fill("4900");
  await sheet(page).getByRole("button", { name: "Save order, KES 4,900" }).click();
  const order = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Kitale Feeds" }) });
  await order.getByRole("button", { name: "It came" }).click();
  await sheet(page).getByLabel("Layers mash (demo)", { exact: true }).fill("90");
  await sheet(page).getByRole("button", { name: "Put into the stores" }).click();
  await expect(order).toContainText("90 kg came of 100 kg");
  await order.getByRole("button", { name: "Pay the bill" }).click();
  await sheet(page).getByText("Bank", { exact: true }).click();
  await sheet(page).getByRole("button", { name: "I paid it" }).click();
  await expect(order.getByText("Paid", { exact: true })).toBeVisible();
  await page.goto("/farm/expenses");
  await expect(page.getByRole("listitem").filter({ hasText: "Kitale Feeds" })).toContainText("KES 4,900");

  await page.goto("/farm/close"); // where it used to be
  await expect(page).toHaveURL(/\/farm\/sales$/);
  const box = page.getByRole("region", { name: "Cash box" });
  await expect(box).toContainText("Never counted before");
  await box.getByRole("button", { name: "Count and close the day" }).click();
  await sheet(page).getByLabel("Cash you counted", { exact: true }).fill("5000");
  await sheet(page).getByLabel("How much are you taking out?", { exact: true }).fill("4000");
  await sheet(page).getByRole("button", { name: "Close the day" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(box.locator(".cb-sum")).toContainText("KES 1,000");
  await box.getByText("How it adds up, and earlier counts").click();
  await expect(box.getByRole("row", { name: /KES 5,000 First count/ })).toBeVisible();

  await page.goto("/farm/attendance");
  await page.getByRole("button", { name: "Start work" }).click();
  await expect(page.getByRole("button", { name: "End work" })).toBeVisible();
});

// Last, because a new price changes what every sale above costs.
test("the owner changes the egg price", async ({ page }) => {
  await signInTo(page, OWNER);
  await page.goto("/farm/settings");
  await page.getByRole("button", { name: "Change price" }).click();
  await page.getByRole("button", { name: "One tray (30 eggs): 10 more" }).click();
  await expect(page.getByLabel("One tray (30 eggs)", { exact: true })).toHaveValue("430");
  await page.getByRole("button", { name: "Save price" }).click();
  await expect(page.getByLabel("Latest changes").getByText("Set the egg price: KES 430 a tray, KES 14 an egg").first()).toBeVisible();
});
