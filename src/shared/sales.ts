import { addDays, dayStart, farmDay, formatDay } from "./time";

/** How long an unpaid online order keeps its eggs while the customer pays by M-Pesa. */
export const HOLD_MINUTES = 15;
/** An order paid in cash at the farm keeps its eggs until the end of the next day: order today, collect today or tomorrow. */
export const cashHoldUntil = (now = new Date()) => dayStart(addDays(farmDay(now), 2));
/** The last day a cash order is kept, as people read it: its hold ends at midnight after that day. */
export const lastHeldDay = (until: string | Date) => formatDay(new Date(+new Date(until) - 1));
/** Fewer free trays than this shows as "Limited" to customers, who never see the number. */
export const LIMITED_BELOW = 5;

export type SaleStatus = "awaiting_payment" | "paid" | "ready" | "collected" | "cancelled" | "voided";
/** `expired` is worked out, not stored: an unpaid order whose time ran out. */
export type ShownStatus = SaleStatus | "expired" | "checking";

type Order = { status: SaleStatus; reservedUntil: Date | string | null; claimedCode: string | null };

/** Whether an unpaid order still keeps its eggs. Once a code is typed in, it does until staff answer. */
export const holdsEggs = (o: Order, now = new Date()) =>
  o.status === "awaiting_payment" && (o.claimedCode !== null || (o.reservedUntil !== null && new Date(o.reservedUntil) > now));

export function shownStatus(o: Order, now = new Date()): ShownStatus {
  if (o.status !== "awaiting_payment") return o.status;
  if (o.claimedCode) return "checking";
  return holdsEggs(o, now) ? "awaiting_payment" : "expired";
}

export const invoiceNo = (n: number | null) => (n === null ? "No number" : `NAT-${String(n).padStart(5, "0")}`);
export const orderNo = (n: number) => `PO-${String(n).padStart(4, "0")}`;
/** What people read out to each other: the end of the order's id. */
export const orderRef = (id: string) => id.slice(-6).toUpperCase();
