import { expect, type Page } from "@playwright/test";
import { DEMO_PASSWORD, DEMO_STAFF } from "../../src/server/modules/demo/people";

export const OWNER = { name: "Olive Owner", phone: "0711000001", password: "test-owner-1" };
const demo = (role: string) => ({ phone: DEMO_STAFF.find((s) => s.role === role)!.phone, password: DEMO_PASSWORD });
export const MANAGER = demo("manager");
export const WORKER = demo("worker");

export async function signIn(page: Page, who: { phone: string; password: string }) {
  await page.goto("/farm/login");
  await page.getByLabel("Email or phone").fill(who.phone);
  await page.getByLabel("Password", { exact: true }).fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function signInTo(page: Page, who: { phone: string; password: string }) {
  await signIn(page, who);
  await expect(page.getByText(/^Good (morning|afternoon|evening), /)).toBeVisible();
}
