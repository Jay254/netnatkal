import { Boxes, HeartPulse, Package, Wheat, type LucideIcon } from "lucide-react";
import type { ItemKind, PaidFrom } from "@shared/schemas";

export type Item = { id: string; name: string; kind: ItemKind; unit: string; lowAt: number | null; active: boolean; demo: boolean; stock: number; usedInWeek: number; daysLeft: number | null; low: boolean };
export type MoveType = "received" | "used" | "wasted" | "count";
export type Move = {
  id: string; type: MoveType; item: string; unit: string; quantity: number | null; counted: number | null; group: string | null; note: string | null; demo: boolean;
  happenedAt: string; enteredBy: string; fromPurchase: boolean; voided: { by: string | null; reason: string | null } | null;
};
export type StoresNow = { items: Item[]; latest: Move[]; groups: { id: string; name: string }[] };
export type Supplier = { id: string; name: string; phone: string | null; supplies: string | null; note: string | null; active: boolean; demo: boolean; orders: number; paid: number; owed: number };
export type Purchase = {
  id: string; number: number; supplier: { id: string; name: string; phone: string | null }; status: "ordered" | "received" | "cancelled"; total: number; billNumber: string | null; note: string | null; demo: boolean;
  createdAt: string; receivedAt: string | null; endReason: string | null; enteredBy: string;
  lines: { itemId: string; name: string; unit: string; quantity: number; received: number | null; cost: number }[]; paid: { at: string; from: PaidFrom } | null;
};
export const KINDS: Record<ItemKind, { label: string; Icon: LucideIcon }> = {
  feed: { label: "Feed", Icon: Wheat }, medicine: { label: "Medicine", Icon: HeartPulse }, packaging: { label: "Trays and packing", Icon: Package }, other: { label: "Other", Icon: Boxes },
};
export const amount = (n: number, unit: string) => `${n.toLocaleString("en-KE")} ${unit}`;
