/*
 * What the API accepts. The forms check with the same schemas, so a phone and the server never disagree.
 * Messages are shown to people as they are.
 */
import { z } from "zod";
import { normalizeEmail, normalizePhone } from "./phone";

export const MIN_PASSWORD = 8;
export const ROLES = ["owner", "manager", "worker"] as const;
export type Role = (typeof ROLES)[number];

const required = (message: string, max = 80) => z.string({ error: message }).trim().min(1, message).max(max, "That is too long");
const optionalText = (max: number) =>
  z.string().trim().max(max, "That is too long").nullish().transform((v) => v || null);

const phone = z.string({ error: "Enter a phone number" }).transform((raw, ctx) => {
  const number = normalizePhone(raw);
  if (!number) ctx.addIssue({ code: "custom", message: "Enter a Kenyan mobile number, like 0712 345 678" });
  return number ?? z.NEVER;
});
const optionalPhone = z.preprocess((v) => (typeof v === "string" && !v.trim() ? null : v), phone.nullish().transform((v) => v ?? null));
const optionalEmail = z.preprocess(
  (v) => (typeof v === "string" ? normalizeEmail(v) || null : v),
  z.email("Enter a full email address").max(120).nullish().transform((v) => v ?? null),
);

const whole = (what: string, min: number, max: number) =>
  z.number({ error: `Enter ${what}` }).int(`Use a whole number for ${what}`).min(min, min > 0 ? `Enter ${what}` : `${what} can't be below ${min}`).max(max, `Check ${what}: that is too many`);

/** Made on the phone, so an entry sent twice is saved once. */
export const clientId = z.uuid("This entry has no valid id");

/** When something happened. Late entries are normal; the future is a mistake (a few minutes of clock error is fine). */
export const happenedAt = z.iso.datetime({ offset: true, error: "Choose a date and time" })
  .transform((v) => new Date(v))
  .refine((d) => d.getTime() <= Date.now() + 5 * 60_000, "That time is in the future")
  .refine((d) => d.getFullYear() >= 2015, "Check the year");

// ── Sign-in ──
export const signInSchema = z.object({
  identifier: required("Enter your email or phone number", 120),
  password: z.string({ error: "Enter your password" }).min(1, "Enter your password").max(200),
});
export const newPassword = z.string({ error: "Choose a password" }).min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters`).max(200);
export const changePasswordSchema = z.object({ current: z.string({ error: "Enter your current password" }).min(1, "Enter your current password").max(200), next: newPassword });

// ── Staff ──
const staffFields = z.object({ name: required("Enter their name"), role: z.enum(ROLES, "Choose what they do"), phone: optionalPhone, email: optionalEmail });
const canSignIn = (v: { phone?: string | null; email?: string | null }) => Boolean(v.phone || v.email);
const CAN_SIGN_IN = { error: "Enter a phone number or an email, so they can sign in", path: ["phone"] };
export const newStaffSchema = staffFields.extend({ password: newPassword }).refine(canSignIn, CAN_SIGN_IN);
export const editStaffSchema = staffFields.extend({ active: z.boolean() }).refine(canSignIn, CAN_SIGN_IN);
export const setPasswordSchema = z.object({ password: newPassword });

// ── Customers ──
const EASY_PIN = /^(\d)\1{5}$/;
const isRun = (pin: string) => "01234567890".includes(pin) || "09876543210".includes(pin);
export const pin = z.string({ error: "Choose a PIN" }).regex(/^\d{6}$/, "Use 6 numbers for your PIN");
export const newPin = pin.refine((v) => !EASY_PIN.test(v) && !isRun(v), "That PIN is too easy to guess");
export const signUpSchema = z.object({
  name: required("Enter your name"),
  phone,
  pin: newPin,
  privacy: z.literal(true, "Please accept the privacy notice"),
});
export const customerSignInSchema = z.object({ phone, pin });
export const customerDetailsSchema = z.object({ name: required("Enter your name") });
export const changePinSchema = z.object({ current: pin, next: newPin });

// ── Flock ──
export const PLACE_KINDS = ["cage_row", "floor_pen"] as const;
export const LAYING = ["not_laying", "laying", "stopped"] as const;
export type LayingStatus = (typeof LAYING)[number];
export const groupSchema = z.object({ name: required("Give the group a name", 40), note: optionalText(300) });
export const newPlacesSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("cage_row"),
    house: required("Give the cages a name", 60),
    sides: z.enum(["one", "both"], "Choose one side or both"),
    rows: whole("the number of rows", 1, 12),
  }),
  z.object({ kind: z.literal("floor_pen"), house: required("Give the pen a name", 60) }),
], "Choose cages or a pen");
export const editPlaceSchema = z.object({ active: z.boolean() });

const event = z.object({ id: clientId, groupId: required("Choose a group"), placeId: required("Choose where"), happenedAt, note: optionalText(300) });
const birds = whole("the number of birds", 1, 100_000);
export const flockEventSchema = z.discriminatedUnion("type", [
  event.extend({ type: z.literal("count"), birds: whole("the number of birds", 0, 100_000), provisional: z.boolean().default(false) }),
  event.extend({ type: z.literal("arrival"), birds }),
  event.extend({ type: z.literal("move"), birds, toPlaceId: required("Choose where they moved to") }),
  event.extend({ type: z.literal("death"), birds }),
  event.extend({ type: z.literal("cull"), birds }),
  event.extend({ type: z.literal("status"), laying: z.enum(LAYING, "Choose if they are laying") }),
], "Choose what happened");
export type FlockEventInput = z.input<typeof flockEventSchema>;
export const reasonSchema = z.object({ reason: required("Say why", 300) });

// ── Eggs ──
/** 1,000 crates: far above a day's eggs, so more is a slip of the finger. */
const MAX_EGGS = 30_000;
const eggs = (what: string, min: number) => whole(what, min, MAX_EGGS);
const eggEntry = z.object({
  id: clientId,
  happenedAt,
  note: optionalText(300),
  /** Only from the owner: record it although the stock goes below zero. */
  override: optionalText(300),
});
export const collectionSchema = eggEntry.omit({ override: true }).extend({
  session: z.enum(["morning", "afternoon"], "Choose morning or afternoon"),
  good: eggs("the good eggs", 0),
  broken: eggs("the broken eggs", 0),
  groupId: z.string().nullish().transform((v) => v || null),
  placeId: z.string().nullish().transform((v) => v || null),
  collectedById: z.string().nullish().transform((v) => v || null),
}).refine((v) => v.good + v.broken > 0, { error: "Enter how many eggs you collected", path: ["good"] });
const goingOut = eggEntry.extend({ eggs: eggs("how many eggs", 1), reason: required("Say why", 100) });
export const eggsOutSchema = z.discriminatedUnion("type", [
  goingOut.extend({ type: z.literal("broken") }),
  goingOut.extend({ type: z.literal("home_use") }),
  goingOut.extend({ type: z.literal("gift"), recipient: required("Enter who got the eggs") }),
], "Choose what happened to the eggs");
export const storeCountSchema = eggEntry.omit({ override: true }).extend({ counted: eggs("how many eggs you counted", 0) });
export const giftAnswerSchema = z.discriminatedUnion("approved", [
  z.object({ approved: z.literal(true), note: optionalText(300) }),
  z.object({ approved: z.literal(false), note: required("Say why not", 300) }),
]);
export const voidEggsSchema = z.object({ reason: required("Say why", 300), override: optionalText(300) });

// ── Settings ──
export const priceSchema = z.object({
  perCrate: whole("the price of a crate", 1, 100_000),
  perLooseEgg: whole("the price of one egg", 1, 10_000),
  /** Empty = from now. A new price never reaches back to sales already made. */
  effectiveFrom: z.iso.datetime({ offset: true, error: "Choose a date and time" }).transform((v) => new Date(v)).nullish(),
});
export const businessSchema = z.object({
  name: required("Enter the business name"),
  phone: optionalPhone,
  location: optionalText(120),
  kraPin: z.string().trim().toUpperCase().nullish().transform((v) => v || null)
    .refine((v) => v === null || /^[A-Z]\d{9}[A-Z]$/.test(v), "A KRA PIN looks like A123456789B"),
});
export const countingModeSchema = z.object({
  mode: z.enum(["whole_farm", "per_group"], "Choose how eggs are counted"),
  fromDate: z.iso.date("Choose a date"),
});
