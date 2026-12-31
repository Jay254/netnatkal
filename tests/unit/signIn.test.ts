import { expect, test } from "vitest";
import { canSkip, pageAfterSignIn, sideOf, signInPage } from "@shared/signIn";

test("what was typed tells a customer from staff", () => {
  expect(sideOf("0712345678", "719355")).toBe("customer");
  expect(sideOf("0712345678", "kuku-demo-1")).toBe("staff");
  expect(sideOf("0712345678", "12345678")).toBe("staff");
  expect(sideOf("owner@farm.co.ke", "719355")).toBe("staff");
  for (const slip of ["7193", "71935", "7193551"]) expect(sideOf("0712345678", slip)).toBeNull();
});

test("everybody lands on their own side, on the page they wanted when it is theirs", () => {
  expect(pageAfterSignIn("staff", null)).toBe("/farm");
  expect(pageAfterSignIn("customer", null)).toBe("/orders");
  expect(pageAfterSignIn("staff", "/farm/health?tab=1")).toBe("/farm/health?tab=1");
  expect(pageAfterSignIn("customer", "/#order")).toBe("/#order");
  expect(pageAfterSignIn("customer", "/farm/sales")).toBe("/orders");
  expect(pageAfterSignIn("staff", "/account")).toBe("/farm");
  expect(pageAfterSignIn("customer", "/farmers")).toBe("/farmers");
});

test("never leaves this site or goes in a circle", () => {
  for (const next of ["https://example.com", "//example.com", "/\\example.com", "/\t/example.com", "javascript:alert(1)", "/login", "/login?next=/orders", "/signin"]) expect(pageAfterSignIn("customer", next), next).toBe("/orders");
  for (const next of ["/farm/login", "/farm/forgot-password"]) expect(pageAfterSignIn("staff", next), next).toBe("/farm");
  expect(new URL(signInPage("/farm/sales?day=1&x=2"), "http://x").searchParams.get("next")).toBe("/farm/sales?day=1&x=2");
});

test("a customer who opens the farm still signs in as staff", () => {
  expect(canSkip("customer", "/farm")).toBe(false);
  expect(canSkip("staff", "/farm")).toBe(true);
  expect(canSkip("staff", "/#order")).toBe(false);
  expect(canSkip("customer", null)).toBe(true);
});
