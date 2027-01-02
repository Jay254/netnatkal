/*
 * What the API accepts. The forms check with the same schemas, so a phone and the server never disagree.
 * Messages are shown to people as they are.
 */
import { z } from "zod";
import { normalizeEmail, normalizePhone } from "./phone";
import { farmDay } from "./time";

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
/** A staff photo: a small square JPEG the browser made, as base64. 200,000 characters is about 150 KB. */
export const photoSchema = z.object({ image: z.string({ error: "Choose a photo" }).min(100, "Choose a photo").max(200_000, "That photo is too big. Choose another.") });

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
/** 1,000 trays: far above a day's eggs, so more is a slip of the finger. */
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
  good: eggs("the good eggs", 0),
  broken: eggs("the broken eggs", 0),
  groupId: z.string().nullish().transform((v) => v || null),
  placeId: z.string().nullish().transform((v) => v || null),
  collectedById: z.string().nullish().transform((v) => v || null),
  /** The treated group's eggs, collected separately while its medicine wears off. */
  apart: z.boolean().default(false),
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
/** What happens to eggs held back after a medicine. */
export const heldEggsSchema = z.object({
  id: clientId, happenedAt, action: z.enum(["thrown_away", "released"], "Choose what happened to them"), eggs: eggs("how many eggs", 1), reason: required("Say why", 300),
});
export const voidEggsSchema = z.object({ reason: required("Say why", 300), override: optionalText(300) });

// ── Selling ──
export const PAYMENT_METHODS = ["cash", "mpesa"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
const shillings = (what: string, min = 1) => whole(what, min, 50_000_000);
export const mpesaCode = z.string({ error: "Enter the M-Pesa code" }).transform((v) => v.replace(/\s/g, "").toUpperCase())
  .refine((v) => /^[A-Z0-9]{10}$/.test(v) && /[A-Z]/.test(v), "An M-Pesa code has 10 letters and numbers, like TLT4XK81QP");
const payment = z.discriminatedUnion("method", [
  z.object({ method: z.literal("cash"), amount: shillings("the cash paid") }),
  z.object({ method: z.literal("mpesa"), amount: shillings("the M-Pesa amount"), code: mpesaCode }),
], "Choose cash or M-Pesa");
const payments = z.array(payment).min(1, "Choose how they paid").max(5);
export const saleSchema = z.object({
  id: clientId,
  happenedAt,
  eggs: whole("how many eggs", 1, MAX_EGGS),
  customerId: z.string().nullish().transform((v) => v || null),
  /** For someone who isn't on the customer list. */
  customerName: optionalText(80),
  customerPhone: optionalPhone,
  discount: shillings("the discount", 0).default(0),
  discountReason: optionalText(100),
  payments,
  /** The eggs are going now. Otherwise they wait in the store, paid for. */
  handOver: z.boolean(),
  note: optionalText(300),
  override: optionalText(300),
}).refine((v) => v.discount === 0 || v.discountReason, { error: "Say why there is a discount", path: ["discountReason"] });
export const payOrderSchema = z.object({ payments, override: optionalText(300) });
export const voidSaleSchema = z.object({ reason: required("Say why", 300), eggsBack: z.boolean({ error: "Did the eggs come back?" }) });
export const orderSchema = z.object({ id: clientId, trays: whole("how many trays", 1, 100), payBy: z.enum(["mpesa", "cash"], { error: "Choose how you will pay" }) });
export const claimSchema = z.object({ code: mpesaCode });

export const CUSTOMER_TYPES = ["individual", "shop", "hotel", "reseller"] as const;
export type CustomerKind = (typeof CUSTOMER_TYPES)[number];
export const customerSchema = z.object({ name: required("Enter their name"), phone: optionalPhone, type: z.enum(CUSTOMER_TYPES, "Choose what kind of buyer") });
export const resetPinSchema = z.object({ pin: newPin });

// ── Money out ──
export const PAID_FROM = ["cash", "mpesa", "bank"] as const;
export type PaidFrom = (typeof PAID_FROM)[number];
export const EXPENSE_KINDS = ["Feed", "Medicine and vet", "Packaging", "Wages", "Transport", "Water and power", "Repairs", "Other"] as const;
export const expenseSchema = z.object({
  id: clientId, happenedAt, amount: shillings("the amount"), category: z.enum(EXPENSE_KINDS, "Choose what kind"), what: required("Say what it was for", 120),
  paidFrom: z.enum(PAID_FROM, "Choose how it was paid"), supplierId: z.string().nullish().transform((v) => v || null),
});
export const cashCloseSchema = z.object({ id: clientId, counted: shillings("the cash you counted", 0), takenOut: shillings("the cash taken out", 0), note: optionalText(300) })
  .refine((v) => v.takenOut <= v.counted, { error: "You can't take out more than was counted", path: ["takenOut"] });

// ── Stores and buying ──
export const ITEM_KINDS = ["feed", "medicine", "packaging", "other"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
const quantity = (what: string, min = 1) => whole(what, min, 1_000_000);
export const itemSchema = z.object({
  name: required("Give it a name", 60), kind: z.enum(ITEM_KINDS, "Choose what kind"), unit: required("Say how it is counted, like kg", 20),
  lowAt: quantity("when to warn", 0).nullish().transform((v) => v ?? null), active: z.boolean().default(true),
});
const itemEntry = z.object({ id: clientId, itemId: required("Choose what"), happenedAt, note: optionalText(300) });
export const itemMovementSchema = z.discriminatedUnion("type", [
  itemEntry.extend({ type: z.literal("received"), quantity: quantity("how much") }),
  itemEntry.extend({ type: z.literal("used"), quantity: quantity("how much"), groupId: z.string().nullish().transform((v) => v || null) }),
  itemEntry.extend({ type: z.literal("wasted"), quantity: quantity("how much"), note: required("Say what happened", 300) }),
  itemEntry.extend({ type: z.literal("count"), counted: quantity("how much you counted", 0) }),
], "Choose what happened");
export const supplierSchema = z.object({ name: required("Enter their name"), phone: optionalPhone, supplies: optionalText(120), note: optionalText(300), active: z.boolean().default(true) });
const noRepeats = (lines: { itemId: string }[]) => new Set(lines.map((l) => l.itemId)).size === lines.length;
export const purchaseSchema = z.object({
  id: clientId, supplierId: required("Choose a supplier"), note: optionalText(300),
  lines: z.array(z.object({ itemId: required("Choose what to buy"), quantity: quantity("how much"), cost: shillings("the cost", 0) })).min(1, "Add something to buy").max(20).refine(noRepeats, "The same thing is on the list twice"),
});
export const receiveSchema = z.object({
  billNumber: optionalText(40), total: shillings("the total on the bill", 0),
  lines: z.array(z.object({ itemId: z.string(), received: quantity("how much came", 0) })).min(1).refine(noRepeats, "The same thing is on the list twice"),
});
export const payBillSchema = z.object({ id: clientId, happenedAt, paidFrom: z.enum(PAID_FROM, "Choose how it was paid") });

// ── Health ──
export const PRODUCT_KINDS = ["vaccine", "medicine"] as const;
export type ProductKind = (typeof PRODUCT_KINDS)[number];
export const GIVING_METHODS = ["drinking_water", "eye_drop", "injection", "spray", "wing_stab", "feed", "other"] as const;
export type GivingMethod = (typeof GIVING_METHODS)[number];
const optionalDay = z.preprocess((v) => v || null, z.iso.date("Choose a date").nullable());
const pastDay = optionalDay.refine((v) => !v || v <= farmDay(), "That date is in the future");
const optionalId = z.string().nullish().transform((v) => v || null);
const withdrawalDays = whole("the withdrawal days", 0, 365);
export const batchSchema = z.object({
  groupId: required("Choose a group"), name: required("Give the batch a name", 60), hatchedOn: pastDay, hatchGuess: z.boolean().default(false),
  arrivedOn: pastDay, source: optionalText(120), note: optionalText(300), active: z.boolean().default(true),
}).refine((v) => !v.hatchedOn || !v.arrivedOn || v.arrivedOn >= v.hatchedOn, { error: "They can't arrive before they hatch", path: ["arrivedOn"] });
/** Empty turns reminders off. */
export const remindersSchema = z.object({ from: optionalDay });
export const ruleSchema = z.object({
  id: optionalId,
  ageDays: whole("the age in days", 0, 1500).nullish().transform((v) => v ?? null),
  repeatDays: whole("the days between doses", 1, 1500).nullish().transform((v) => v ?? null),
  note: optionalText(120),
}).refine((v) => v.ageDays !== null || v.repeatDays !== null, { error: "Enter an age, or how often it repeats", path: ["ageDays"] });
export const productSchema = z.object({
  name: required("Copy the name from the label"), kind: z.enum(PRODUCT_KINDS, "Choose vaccine or medicine"),
  description: optionalText(300), protects: optionalText(200), method: z.preprocess((v) => v || null, z.enum(GIVING_METHODS).nullable()), dose: optionalText(300),
  storage: optionalText(300), precautions: optionalText(500), withdrawalDays: withdrawalDays.nullish().transform((v) => v ?? null), source: optionalText(300),
  photoId: optionalId, active: z.boolean().default(true), rules: z.array(ruleSchema).max(20).default([]),
});
export const approveProductSchema = z.object({ vetName: required("Enter the vet's name"), vetDate: z.iso.date("When did the vet check it?").refine((v) => v <= farmDay(), "That date is in the future") });
export const treatmentSchema = z.object({
  id: clientId, happenedAt, productId: required("Choose what was given"), batchId: required("Choose which birds"),
  /** From a reminder: the dose being given. */
  ruleId: optionalId,
  birds: whole("the number of birds", 1, 100_000), lotNumber: optionalText(60), expiresOn: optionalDay,
  /** Only used when the library doesn't know it. */
  withdrawalDays: withdrawalDays.nullish().transform((v) => v ?? null),
  /** Who gave it; empty is whoever enters it. */
  givenById: optionalId,
  eggsApart: z.boolean().default(false), note: optionalText(300), photoId: optionalId,
  checked: z.literal(true, "Go through the checks first"),
  /** From the owner or manager: give it in spite of a warning. */
  override: optionalText(300),
});
export const setWithdrawalSchema = z.object({ days: withdrawalDays, source: required("Say where the number comes from", 300) });

// ── People at work ──
export const attendanceFixSchema = z.object({
  inAt: happenedAt, outAt: z.preprocess((v) => v || null, happenedAt.nullable()), reason: required("Say why you are changing this", 300),
}).refine((v) => !v.outAt || v.outAt > v.inAt, { error: "The end must be after the start", path: ["outAt"] });

// ── Settings ──
export const priceSchema = z.object({
  perCrate: whole("the price of a tray", 1, 100_000),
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
  vetName: optionalText(80),
  vetPhone: optionalPhone,
  /** Without a Till, online orders are paid at the farm (cash, or M-Pesa Send Money or Pochi la Biashara); with one, customers can also pay to it as they order. */
  till: z.string().trim().nullish().transform((v) => v || null)
    .refine((v) => v === null || /^\d{5,7}$/.test(v), "A Till number has 5 to 7 digits"),
});
export const countingModeSchema = z.object({
  mode: z.enum(["whole_farm", "per_group"], "Choose how eggs are counted"),
  fromDate: z.iso.date("Choose a date"),
});
