import type { CustomerKind, PaidFrom, PaymentMethod } from "@shared/schemas";
import type { ShownStatus } from "@shared/sales";

export type SalePayment = { id: string; method: PaymentMethod; amount: number; code: string | null; receivedAt: string; refundedAt: string | null; verified: { at: string; by: string | null } | null };
export type Sale = {
  id: string; number: number | null; channel: "counter" | "online"; status: ShownStatus; customerId: string | null; customerName: string; customerPhone: string | null;
  payBy: PaymentMethod; eggs: number; perCrate: number; perLooseEgg: number; discount: number; discountReason: string | null; total: number; note: string | null; overrideReason: string | null;
  reservedUntil: string | null; claimedCode: string | null; claimedAt: string | null; demo: boolean; happenedAt: string; enteredAt: string; enteredBy: string | null;
  paidAt: string | null; readyAt: string | null; collectedAt: string | null; handedOverBy: string | null; ended: { at: string; by: string | null; reason: string | null } | null; payments: SalePayment[];
};
/** What workers get instead: no money, no codes. */
export type WorkerOrder = Pick<Sale, "id" | "number" | "channel" | "status" | "payBy" | "customerName" | "eggs" | "note" | "demo" | "enteredAt" | "paidAt" | "readyAt" | "collectedAt" | "handedOverBy">;
export type Buyer = { id: string; name: string; phone: string | null; type: CustomerKind };
export type Counter = { price: { perCrate: number; perLooseEgg: number } | null; stock: number; held: number; paidWaiting: number; reserved: number; free: number; customers: Buyer[]; latest: Sale[] };

export const STATUS: Record<ShownStatus, { label: string; pill: string }> = {
  awaiting_payment: { label: "Not paid yet", pill: "pill-amber" },
  checking: { label: "Code to check", pill: "pill-blue" },
  expired: { label: "Ran out of time", pill: "pill-gray" },
  paid: { label: "Paid, to pack", pill: "pill-gold" },
  ready: { label: "Ready to collect", pill: "pill-green" },
  collected: { label: "Collected", pill: "pill-green" },
  cancelled: { label: "Cancelled", pill: "pill-gray" },
  voided: { label: "Money given back", pill: "pill-gray" },
};
export const METHODS: Record<PaymentMethod, string> = { cash: "Cash", mpesa: "M-Pesa" };
export const PAID_FROM_LABELS: Record<PaidFrom, string> = { cash: "Cash box", mpesa: "M-Pesa", bank: "Bank" };
export const BUYER_TYPES: Record<CustomerKind, string> = { individual: "Person", shop: "Shop", hotel: "Hotel", reseller: "Reseller" };
export const paidWith = (s: Sale) => [...new Set(s.payments.map((p) => METHODS[p.method]))].join(" and ");
