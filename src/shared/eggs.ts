/* Eggs are always whole eggs. Crates exist only where people read or type them. */
export const EGGS_PER_CRATE = 30;

export const toEggs = (crates: number, loose: number) => crates * EGGS_PER_CRATE + loose;

/** Whole crates and the eggs left over, for zero or more eggs. */
export const splitEggs = (eggs: number) => ({ crates: Math.floor(eggs / EGGS_PER_CRATE), loose: eggs % EGGS_PER_CRATE });

/** The way we say it: "52 crates + 14 eggs". */
export function formatEggs(eggs: number): string {
  const { crates, loose } = splitEggs(Math.abs(eggs));
  const parts = [
    ...(crates ? [`${crates.toLocaleString("en-KE")} ${crates === 1 ? "crate" : "crates"}`] : []),
    ...(loose || !crates ? [`${loose} ${loose === 1 ? "egg" : "eggs"}`] : []),
  ];
  // The minus belongs to the whole amount, so say it in a word when there are two parts.
  return eggs < 0 ? (parts.length > 1 ? `minus ${parts.join(" + ")}` : `-${parts[0]}`) : parts.join(" + ");
}

/** What eggs are worth in whole shillings: full crates at the crate price, the rest at the loose price. */
export function eggValue(eggs: number, price: { perCrate: number; perLooseEgg: number }): number {
  const { crates, loose } = splitEggs(eggs);
  return crates * price.perCrate + loose * price.perLooseEgg;
}

export type CountMode = "whole_farm" | "per_group";

/** How eggs are counted on a day, given the changes (any order). Before the first change: the whole farm together. */
export function modeOn(day: string, changes: readonly { mode: CountMode; fromDate: string }[]): CountMode {
  let found: { mode: CountMode; fromDate: string } | undefined;
  for (const c of changes) if (c.fromDate <= day && (!found || c.fromDate > found.fromDate)) found = c;
  return found?.mode ?? "whole_farm";
}
