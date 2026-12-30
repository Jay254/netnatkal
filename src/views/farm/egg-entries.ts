import { ClipboardCheck, Egg, EggOff, Gift, Home, PackageCheck, PackageX, ShoppingBasket, Trash2, Undo2, type LucideIcon } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { SESSIONS, type EggDay, type EggType } from "./eggs-types";

/* How one line of the egg record is named and written, wherever it shows. */
export type DayEntry = EggDay["entries"][number];

export const ENTRY_ICONS: Record<EggType, LucideIcon> = { collected: Egg, broken: EggOff, gift: Gift, home_use: Home, sold: ShoppingBasket, returned: Undo2, count: ClipboardCheck, held: PackageX, released: PackageCheck, thrown_away: Trash2 };
export const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-KE", { timeZone: "Africa/Nairobi", hour: "2-digit", minute: "2-digit" });
export const signed = (n: number) => (n > 0 ? `+ ${formatEggs(n)}` : n < 0 ? `− ${formatEggs(-n)}` : formatEggs(0));
export const amountOf = (e: DayEntry) => (e.type === "count" ? formatEggs(e.counted!) : e.type === "collected" && e.held !== null ? `${formatEggs(e.held)} held` : signed(e.type === "thrown_away" ? e.held! : e.eggs!));

export function titleOf(e: DayEntry): string {
  switch (e.type) {
    case "collected": return `${SESSIONS[e.collection!.session]} collection${e.collection!.group ? `, ${e.collection!.group}` : ""}`;
    case "broken": return "Broken in the store";
    case "gift": return `Given free to ${e.gift!.recipient}`;
    case "home_use": return "Home use";
    case "sold": return `Sold to ${e.sale?.customerName ?? "a customer"}`;
    case "returned": return `Came back from ${e.sale?.customerName ?? "a customer"}`;
    case "held": return "Moved to the held eggs";
    case "released": return "Held eggs put back for sale";
    case "thrown_away": return "Held eggs thrown away";
    case "count": return e.isOpening ? "First count: the record starts" : "Store counted";
  }
}
