import { expect, test } from "@playwright/test";

test("a customer sees the price, makes an account and signs back in", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/a tray of 30 eggs/)).toBeVisible();
  await page.getByRole("button", { name: "How many trays?: 1 more" }).click();
  await expect(page.getByTestId("order-total")).toContainText("60 eggs");

  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: "Make an account" }).click();
  await page.getByLabel("Your name").fill("Akinyi Buyer");
  await page.getByLabel("Phone number").fill("0733 000 001");
  await page.getByLabel("Choose a PIN").fill("123456");
  await page.getByRole("button", { name: "Make account" }).click();
  await expect(page.getByText("That PIN is too easy to guess")).toBeVisible();
  await page.getByLabel("Choose a PIN").fill("719355");
  await page.getByRole("button", { name: "Make account" }).click();
  await expect(page.getByText("Please accept the privacy notice")).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Make account" }).click();

  await page.getByRole("link", { name: "Akinyi, your details" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.getByLabel("Phone number").fill("+254733000001");
  await page.getByLabel("PIN or password").fill("719355");
  await page.getByRole("button", { name: "Sign in to your account" }).click();
  await expect(page.getByRole("link", { name: "Akinyi, your details" })).toBeVisible();

  // Being a customer opens nothing on the farm side.
  await page.goto("/farm/flock");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});
