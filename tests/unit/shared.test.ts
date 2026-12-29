import { describe, expect, it } from "vitest";
import { normalizePhone } from "@shared/phone";
import { businessSchema, happenedAt, newPin, newStaffSchema, priceSchema } from "@shared/schemas";
import { farmDay, fromFarmInput, toFarmInput } from "@shared/time";

describe("phone numbers", () => {
  it.each(["0712345678", "712345678", "+254 712 345 678", "254712345678", "0712-345-678"])("reads %s", (raw) => {
    expect(normalizePhone(raw)).toBe("0712345678");
  });
  it.each(["", "12345", "0812345678", "07123456789"])("refuses %s", (raw) => expect(normalizePhone(raw)).toBeNull());
});

describe("farm time", () => {
  it("uses the Nairobi day, whatever the server's clock is set to", () => {
    expect(farmDay(new Date("2026-12-29T20:59:00Z"))).toBe("2026-12-29");
    expect(farmDay(new Date("2026-12-29T21:00:00Z"))).toBe("2026-12-30");
  });
  it("turns a form value into the right moment and back", () => {
    expect(fromFarmInput("2026-12-29T06:30").toISOString()).toBe("2026-12-29T03:30:00.000Z");
    expect(toFarmInput(new Date("2026-12-29T03:30:00Z"))).toBe("2026-12-29T06:30");
  });
});

describe("what forms accept", () => {
  it("keeps money in whole shillings", () => {
    expect(priceSchema.safeParse({ perCrate: 420, perLooseEgg: 14 }).success).toBe(true);
    expect(priceSchema.safeParse({ perCrate: 420.5, perLooseEgg: 14 }).success).toBe(false);
    expect(priceSchema.safeParse({ perCrate: 0, perLooseEgg: 14 }).success).toBe(false);
  });
  it("refuses PINs that are easy to guess", () => {
    for (const bad of ["111111", "123456", "654321", "012345", "12345"]) expect(newPin.safeParse(bad).success, bad).toBe(false);
    expect(newPin.safeParse("482915").success).toBe(true);
  });
  it("accepts late entries but not future ones", () => {
    const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
    expect(happenedAt.safeParse(iso(-3 * 86_400_000)).success).toBe(true);
    expect(happenedAt.safeParse(iso(3_600_000)).success).toBe(false);
  });
  it("needs a phone or an email for staff, and treats blanks as empty", () => {
    const base = { name: "Kip", role: "worker", password: "long-enough" };
    expect(newStaffSchema.safeParse({ ...base, phone: "", email: "" }).success).toBe(false);
    expect(newStaffSchema.parse({ ...base, phone: "0712 345 678", email: "" })).toMatchObject({ phone: "0712345678", email: null });
  });
  it("checks the shape of a KRA PIN", () => {
    expect(businessSchema.parse({ name: "N", kraPin: "p051234567x" }).kraPin).toBe("P051234567X");
    expect(businessSchema.safeParse({ name: "N", kraPin: "12345" }).success).toBe(false);
  });
});
