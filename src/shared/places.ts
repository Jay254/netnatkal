export type PlaceName = { kind: "cage_row" | "floor_pen"; house: string; side: "left" | "right" | null; row: number | null };

/** "Left side, row 1 (top)" within a house, or the pen's own name. */
export function placeInHouse({ kind, house, side, row }: PlaceName): string {
  if (kind === "floor_pen") return house;
  const where = side ? `${side === "left" ? "Left" : "Right"} side, row ${row}` : `Row ${row}`;
  return row === 1 ? `${where} (top)` : where;
}

/** The same with the house in front, for lists that mix houses. */
export const placeName = (p: PlaceName) => (p.kind === "floor_pen" ? p.house : `${p.house}: ${placeInHouse(p)}`);
