import { expect, test, type Page } from "@playwright/test";
import { MANAGER, OWNER, signInTo, WORKER } from "./people";

const sheet = (page: Page) => page.getByRole("dialog");
const panel = (page: Page) => page.getByRole("region", { name: "Eggs" });
const total = (page: Page) => page.getByRole("region", { name: "Egg record" }).locator(".total");
const eggs = async (page: Page, crates: string, loose: string) => {
  await sheet(page).getByLabel("Crates", { exact: true }).fill(crates);
  await sheet(page).getByLabel("Loose eggs", { exact: true }).fill(loose);
};

// The demo farm starts today with 143 crates + 19 eggs, and a gift waiting for approval.
test.describe.configure({ mode: "serial" });

test("a worker records a collection and a gift", async ({ page }) => {
  await signInTo(page, WORKER);
  await expect(panel(page).locator(".fe-stock")).toHaveText("143 crates + 19 eggs");
  await expect(page.getByRole("button", { name: "Count the store" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Gifts to approve" })).toHaveCount(0);

  // Collecting, with the answer lost on the way back: sent twice, counted once.
  await page.getByRole("button", { name: "Record collection" }).click();
  await sheet(page).getByRole("radio", { name: "Morning" }).check();
  await sheet(page).getByRole("button", { name: "Add a note" }).click(); // scrolls the empty field out of sight
  await sheet(page).getByRole("button", { name: "Save" }).click();
  await expect(sheet(page).locator(".f-error")).toBeInViewport();
  await eggs(page, "26", "4");
  await sheet(page).getByLabel("Broken eggs", { exact: true }).fill("5");
  await page.route("**/api/farm/eggs/collections", async (route) => { await route.fetch(); await route.abort(); }, { times: 1 });
  await sheet(page).getByRole("button", { name: "Save 26 crates + 4 eggs" }).click();
  await expect(sheet(page).getByRole("alert")).toContainText("No connection to the farm server");
  await sheet(page).getByRole("button", { name: "Save 26 crates + 4 eggs" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(panel(page).locator(".fe-stock")).toHaveText("169 crates + 23 eggs");
  await expect(panel(page).getByRole("listitem").filter({ hasText: "Morning" })).toContainText("5 broken");

  // The same round again is pointed out, and an impossible number has to be confirmed.
  await page.getByRole("button", { name: "Record collection" }).click();
  await sheet(page).getByRole("radio", { name: "Morning" }).check();
  await expect(sheet(page).getByText(/Morning eggs are already recorded: 26 crates \+ 4 eggs/)).toBeVisible();
  await eggs(page, "260", "0");
  await sheet(page).getByRole("button", { name: "Save 260 crates" }).click();
  await expect(sheet(page).getByRole("alert")).toContainText("more eggs today than you have laying hens");
  await sheet(page).getByRole("button", { name: "Close" }).click();

  // A gift, and more eggs than there are
  await page.getByRole("button", { name: "Broken, given or eaten" }).click();
  await sheet(page).getByRole("button", { name: /Given free/ }).click();
  await eggs(page, "999", "");
  await sheet(page).getByLabel("Who got them?").fill("Mama Test");
  await sheet(page).getByText("Friend", { exact: true }).click();
  await sheet(page).getByRole("button", { name: "Save 999 crates" }).click();
  await expect(sheet(page).getByRole("alert")).toBeVisible();
  await expect(sheet(page).getByLabel(/Record it anyway/)).toHaveCount(0);
  await eggs(page, "1", "");
  await sheet(page).getByRole("button", { name: "Save 1 crate" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(panel(page).locator(".fe-stock")).toHaveText("168 crates + 23 eggs");

  await page.goto("/farm/eggs");
  await expect(total(page)).toContainText("168 crates + 23 eggs");
  await expect(page.getByRole("listitem").filter({ hasText: "Given free to Mama Test" })).toContainText("Waiting for approval");
  await expect(page.getByText(/KES/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Entered by mistake?" })).toHaveCount(0);
  await page.getByRole("button", { name: "The day before" }).click();
  await expect(page.getByRole("heading", { name: "Yesterday" })).toBeVisible();
  await expect(total(page)).toContainText("143 crates + 19 eggs");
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
  await expect(panel(page).locator(".fe-stock")).toHaveText("168 crates + 20 eggs");
});

test("only the owner can go below zero, with a reason, and cancels it", async ({ page }) => {
  await signInTo(page, OWNER);
  await page.goto("/farm/eggs");
  await page.getByRole("button", { name: "Broken, given or eaten" }).click();
  await sheet(page).getByRole("button", { name: /Home use/ }).click();
  await eggs(page, "200", "");
  await sheet(page).getByText("Eaten at home").click();
  await sheet(page).getByRole("button", { name: "Save 200 crates" }).click();
  await sheet(page).getByLabel(/Record it anyway/).fill("Collection not entered yet");
  await sheet(page).getByRole("button", { name: "Save 200 crates" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(panel(page).getByText("below zero.")).toBeVisible();
  const entry = page.getByRole("listitem").filter({ hasText: "Collection not entered yet" });
  await entry.getByRole("button", { name: "Entered by mistake?" }).click();
  await entry.getByLabel("Why cancel this entry?").fill("Only a test");
  await entry.getByRole("button", { name: "Cancel entry" }).click();
  await expect(entry.getByText("Cancelled by Olive Owner: Only a test")).toBeVisible();
  await expect(total(page)).toContainText("168 crates + 20 eggs");
});
