import type { ShownStatus } from "@shared/sales";
import { spokenPhone } from "./phone";

export type ShopOrder = {
  id: string; ref: string; invoice: string | null; status: ShownStatus; payBy: "mpesa" | "cash"; eggs: number; perCrate: number; perLooseEgg: number; discount: number; total: number;
  orderedAt: string; reservedUntil: string | null; claimedCode: string | null; paidAt: string | null; collectedAt: string | null; payments: { method: "cash" | "mpesa"; amount: number; code: string | null }[];
};
export type ShopBusiness = { name: string; phone: string | null; location: string | null; till: string | null };

/** What each state means to the person who ordered. */
export const SAYS: Record<ShownStatus, { title: string; pill: string; text: (b: ShopBusiness) => string }> = {
  awaiting_payment: { title: "Waiting for your payment", pill: "pill-amber", text: () => "" },
  checking: { title: "We are checking your payment", pill: "pill-blue", text: (b) => `This page changes when we have found it. ${b.phone ? `Nothing yet? Call ${spokenPhone(b.phone)}.` : ""}` },
  expired: { title: "This order ran out of time", pill: "pill-gray", text: () => "We stopped keeping the eggs for you. Please don't pay for this order now: make a new one." },
  paid: { title: "Paid. Thank you!", pill: "pill-green", text: () => "Your eggs are kept for you. Show this page when you collect them." },
  ready: { title: "Packed and ready", pill: "pill-green", text: () => "Your eggs are packed. Show this page when you collect them." },
  collected: { title: "Collected", pill: "pill-green", text: () => "Enjoy your eggs." },
  cancelled: { title: "Cancelled", pill: "pill-gray", text: (b) => (b.phone ? `Did you pay for it? Call ${spokenPhone(b.phone)}.` : "Did you pay for it? Please call the farm.") },
  voided: { title: "Cancelled after payment", pill: "pill-gray", text: (b) => (b.phone ? `Questions about your money? Call ${spokenPhone(b.phone)}.` : "Questions about your money? Please call the farm.") },
};
