/* Eggs are always kept as whole eggs. Trays exist only where people read or type them. (The price field is still called `perCrate`: the same 30 eggs.) */
export const EGGS_PER_TRAY = 30;

export const toEggs = (trays: number, loose: number) => trays * EGGS_PER_TRAY + loose;

/** Whole trays and the eggs left over, for zero or more eggs. */
export const splitEggs = (eggs: number) => ({ trays: Math.floor(eggs / EGGS_PER_TRAY), loose: eggs % EGGS_PER_TRAY });

/** The way we say it: "52 trays + 14 eggs". */
export function formatEggs(eggs: number): string {
  if (eggs === 0) return "0 trays";
  const { trays, loose } = splitEggs(Math.abs(eggs));
  const parts = [
    ...(trays ? [`${trays.toLocaleString("en-KE")} ${trays === 1 ? "tray" : "trays"}`] : []),
    ...(loose ? [`${loose} ${loose === 1 ? "egg" : "eggs"}`] : []),
  ];
  // The minus belongs to the whole amount, so say it in a word when there are two parts.
  return eggs < 0 ? (parts.length > 1 ? `minus ${parts.join(" + ")}` : `-${parts[0]}`) : parts.join(" + ");
}

/** What eggs are worth in whole shillings: full trays at the tray price, the rest at the loose price. */
export function eggValue(eggs: number, price: { perCrate: number; perLooseEgg: number }): number {
  const { trays, loose } = splitEggs(eggs);
  return trays * price.perCrate + loose * price.perLooseEgg;
}

export type CountMode = "whole_farm" | "per_group";

/** How eggs are counted on a day, given the changes (any order). Before the first change: the whole farm together. */
export function modeOn(day: string, changes: readonly { mode: CountMode; fromDate: string }[]): CountMode {
  let found: { mode: CountMode; fromDate: string } | undefined;
  for (const c of changes) if (c.fromDate <= day && (!found || c.fromDate > found.fromDate)) found = c;
  return found?.mode ?? "whole_farm";
}
