import { expect, test, type Page } from "@playwright/test";
import { addDays, dayStart, farmDay } from "../../src/shared/time";
import { MANAGER, OWNER, signInTo, WORKER } from "./people";

/* The product, dose and days are made up for this test. They are not advice. */
const NAME = "Test vaccine (made up)";
const sheet = (page: Page) => page.getByRole("dialog");
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true }).click();
const save = (page: Page, name: string | RegExp) => sheet(page).getByRole("button", { name }).click();

test.describe.configure({ mode: "serial" });
// The other specs collect eggs on the same farm meanwhile, so this group's eggs are "kept apart" and nothing of theirs is held.

test("a draft becomes a reminder, and is checked before it is given", async ({ page }) => {
  await signInTo(page, OWNER);
  await page.goto("/farm/health");
  await expect(page.getByText("no vaccine or medicine has been approved", { exact: false })).toBeVisible();

  await tab(page, "Batches");
  await page.getByRole("button", { name: "Add a batch" }).click();
  await sheet(page).getByLabel("Which group are they in?").selectOption({ index: 1 });
  await sheet(page).getByLabel("Name of the batch").fill("Test batch");
  await sheet(page).getByLabel("Or their age now", { exact: true }).fill("30");
  await expect(sheet(page).getByLabel("Hatch date", { exact: true })).toHaveValue(addDays(farmDay(), -210));
  await expect(sheet(page).getByLabel("The hatch date is a guess")).toBeChecked();
  await save(page, "Save batch");
  await expect(page.getByText("30 weeks old")).toBeVisible();
  await page.getByRole("button", { name: "Reminders" }).click();
  await sheet(page).getByText("Yes", { exact: true }).click();
  await sheet(page).getByLabel("Starting from").fill(addDays(farmDay(), -7));
  await save(page, "Save");

  await tab(page, "Medicines");
  await page.getByRole("button", { name: "Add the first one" }).click();
  // A picture made here, larger than the server takes, so that the phone has to make it smaller.
  const png = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 2400, height: 1800 });
    const draw = canvas.getContext("2d")!;
    draw.fillStyle = "#ddd"; draw.fillRect(0, 0, 2400, 1800);
    draw.fillStyle = "#222"; draw.font = "160px sans-serif"; draw.fillText("TEST PICTURE", 500, 900);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await sheet(page).locator("input[type=file]").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await expect(sheet(page).getByRole("img", { name: "Photo of the packaging" })).toHaveJSProperty("naturalWidth", 1600);
  await sheet(page).getByLabel("Name on the label").fill(NAME);
  await sheet(page).getByLabel("What does it protect against?").fill("Nothing: it is a test");
  await sheet(page).getByLabel("How is it given?").selectOption("drinking_water");
  await sheet(page).getByLabel("Dose", { exact: true }).fill("Made up");
  await sheet(page).getByLabel("Egg withdrawal period", { exact: true }).fill("3");
  await sheet(page).getByLabel("Where does this information come from?").fill("A browser test");
  await sheet(page).getByRole("button", { name: "Add a time" }).click();
  await sheet(page).getByLabel("At this age", { exact: true }).fill("208"); // two days ago
  await save(page, "Save as a draft");
  await expect(page.getByText("Draft", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Approve" }).click();
  await sheet(page).getByLabel("Which vet checked it?").fill("Test Vet");
  await sheet(page).getByLabel("On which day?").fill(farmDay());
  await expect(sheet(page).getByRole("button", { name: "Approve" })).toHaveCount(0);
  await sheet(page).getByLabel(/The vet checked the dose/).check();
  await save(page, "Approve");
  await expect(page.getByText("Vet approved", { exact: true })).toBeVisible();
  await tab(page, "Due");
  await expect(page.getByText("2 days late")).toBeVisible();
});

test("a worker is reminded, stopped by an expired bottle, and gives a good one", async ({ page }) => {
  await signInTo(page, WORKER);
  await expect(page.getByText(`${NAME} for Test batch: 2 days late`, { exact: false })).toBeVisible();
  await page.goto("/farm/health");
  await expect(page.getByRole("button", { name: "Add a medicine" })).toHaveCount(0);
  await page.getByRole("button", { name: "Give", exact: true }).click();
  await expect(sheet(page).getByRole("img", { name: `The packaging of ${NAME}` })).toBeVisible();
  await expect(sheet(page).getByRole("button", { name: "Mark as given" })).toHaveCount(0);
  const expiry = sheet(page).getByLabel("Expiry date on the bottle");
  await expiry.fill(addDays(farmDay(), -1));
  for (const box of await sheet(page).getByRole("group", { name: "Four checks" }).getByRole("checkbox").all()) await box.check();
  await expect(sheet(page).getByRole("alert")).toContainText("Stop. Ask the owner or manager.");
  await expect(sheet(page).getByRole("button", { name: "Mark as given" })).toHaveCount(0);

  await expiry.fill(addDays(farmDay(), 90));
  await expect(sheet(page).getByRole("alert")).toHaveCount(0);
  await sheet(page).getByLabel(/The date on the bottle is/).check();
  await sheet(page).getByRole("button", { name: /^All .* birds/ }).click();
  await sheet(page).getByLabel(/collected and kept apart/).check();
  await save(page, "Mark as given");
  await expect(sheet(page)).toContainText(/Don't sell the eggs of .* for 3 days/);
  await save(page, "Done");
  await expect(page.getByText("2 days late")).toHaveCount(0);

  // The next collection says so before anything is typed.
  await page.goto("/farm/eggs");
  await expect(page.getByRole("region", { name: "Held eggs" })).toBeVisible();
  await page.getByRole("button", { name: "Record collection" }).click();
  await expect(sheet(page)).toContainText("Some eggs must be kept apart.");
  await sheet(page).getByLabel(/^These are the eggs of/).check();
  await expect(sheet(page)).toContainText("Don't sell these eggs.");
});

test("the egg table opens a day", async ({ page }) => {
  await signInTo(page, WORKER);
  await page.goto("/farm/eggs");
  const table = page.getByRole("region", { name: "Daily record" });
  await expect(table.locator("tbody tr").nth(7)).toBeVisible();
  await table.getByRole("tab", { name: "7 days" }).click();
  await expect(table.locator("tbody tr")).toHaveCount(7);
  await expect(table.locator("tfoot")).toContainText("Total (7 days)");
  // Nothing of it may be cut off on a phone: every number stays inside its own column.
  const cutOff = () => page.locator(".eg-table :is(td, th)").evaluateAll((cells) => cells.filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.textContent));
  expect(await cutOff()).toEqual([]);
  const inStore = await table.locator("tbody tr").nth(1).locator(".strong b").last().innerText();
  await table.locator(".et-day").nth(1).click();
  const record = page.getByRole("region", { name: "Egg record" });
  await expect(record.getByRole("heading", { name: "Yesterday" })).toBeInViewport();
  await expect(record.locator(".total .strong b")).toHaveText(inStore);
  expect(await cutOff()).toEqual([]);
  await record.getByRole("button", { name: "Next day" }).click();
  await expect(record.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(record.getByRole("button", { name: "Next day" })).toBeDisabled();
  // Any heading sorts, the most first, then the fewest.
  const stock = async () => (await table.locator("tbody tr").evaluateAll((rows) => rows.map((r) => Number([...r.querySelectorAll(".strong b")].pop()!.textContent))));
  await table.getByRole("button", { name: "In store" }).click();
  expect(await stock()).toEqual((await stock()).sort((a, b) => b - a));
  await table.getByRole("button", { name: "In store" }).click();
  expect(await stock()).toEqual((await stock()).sort((a, b) => a - b));
});

test("a manager sees who gave it and cancels a mistake", async ({ page }) => {
  await signInTo(page, MANAGER);
  await page.goto("/farm/health");
  await tab(page, "Given");
  await expect(page.getByText(/Given by /)).toBeVisible();
  await expect(page.getByText(new RegExp(`Eggs held until ${dayStart(addDays(farmDay(), 4)).toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi", day: "numeric", month: "short" })}`))).toBeVisible();
  await page.getByRole("button", { name: "Entered by mistake?" }).click();
  await page.getByLabel("Why cancel this entry?").fill("Only a test");
  await page.getByRole("button", { name: "Cancel entry" }).click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  await tab(page, "Due");
  await expect(page.getByText("2 days late")).toBeVisible();
});
