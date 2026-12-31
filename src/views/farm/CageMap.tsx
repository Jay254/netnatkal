import { Egg } from "lucide-react";
import { count, LAYING_LABELS, type Cell } from "./flock-types";

type Pick = { name: string; value: string; onPick: (id: string) => void; needsBirds: boolean };
type Props = { cells: Cell[]; onTap?: (cell: Cell) => void; pick?: Pick; flash?: string | null; label: string };

const SIDE = { left: "Left side", right: "Right side" };

/**
 * The birds' homes drawn the way they stand: sides next to each other, top row at the top. To look at, tap, or choose from.
 * A row shows its number of birds only once somebody has counted it. An estimate for the group is split over its rows
 * when it is entered, and those shares are nobody's count, so they are not shown (rule 14).
 */
export default function CageMap({ cells, onTap, pick, flash, label }: Props) {
  const houses = [...new Set(cells.map((c) => c.house))];

  const box = (cell: Cell) => {
    const counted = cell.birds > 0 && !cell.provisional;
    const about = `${cell.name}, ${cell.birds === 0 ? "empty" : counted ? `${count(cell.birds)} birds` : "not counted"}${cell.birds > 0 && cell.laying ? `, ${LAYING_LABELS[cell.laying].toLowerCase()}` : ""}`;
    const look = `cm-cell${cell.birds > 0 ? ` ${cell.laying ?? ""}` : " empty"}${cell.id === flash ? " flash" : ""}`;
    const inside = (
      <>
        {cell.birds === 0 ? <b>Empty</b> : counted ? <b>{count(cell.birds)}</b> : cell.kind === "floor_pen" && cell.laying && <span className="cm-status">{LAYING_LABELS[cell.laying]}</span>}
        {cell.birds > 0 && cell.laying === "laying" && <Egg size={18} className="cm-egg" aria-hidden="true" />}
      </>
    );
    if (pick) {
      const off = pick.needsBirds && cell.birds === 0;
      return (
        <label key={cell.id} className={`${look}${pick.value === cell.id ? " on" : ""}${off ? " off" : ""}`}>
          <input type="radio" name={pick.name} aria-label={about} checked={pick.value === cell.id} disabled={off} onChange={() => pick.onPick(cell.id)} />
          {inside}
        </label>
      );
    }
    return onTap
      ? <button key={cell.id} type="button" className={look} aria-label={about} onClick={() => onTap(cell)}>{inside}</button>
      : <div key={cell.id} className={look} role="img" aria-label={about}>{inside}</div>;
  };

  return (
    <div className="cm" role={pick ? "radiogroup" : "group"} aria-label={label}>
      {houses.map((house) => {
        const here = cells.filter((c) => c.house === house);
        if (here[0].kind === "floor_pen") {
          return <div key={house} className="cm-house"><p className="cm-name">{house}</p><div className="cm-pen">{here.map(box)}</div></div>;
        }
        const sides = [...new Set(here.map((c) => c.side))];
        const rows = [...new Set(here.map((c) => c.row ?? 1))].sort((a, b) => a - b);
        return (
          <div key={house} className="cm-house">
            <p className="cm-name">{house}</p>
            <div className="cm-cage" style={{ gridTemplateColumns: `auto repeat(${sides.length}, minmax(0, 1fr))` }}>
              {sides[0] && <><span />{sides.map((s) => s && <span key={s} className="cm-side">{SIDE[s]}</span>)}</>}
              {rows.map((row) => [
                <span key={`r${row}`} className="cm-row">{row === 1 ? "Top" : row}</span>,
                ...sides.map((s) => {
                  const cell = here.find((c) => c.row === row && c.side === s);
                  return cell ? box(cell) : <span key={`${s}${row}`} />;
                }),
              ])}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** A thumbnail of the same drawing, for the first page. */
export function MiniCage({ cells }: { cells: Cell[] }) {
  const columns = new Set(cells.map((c) => `${c.house}${c.side}`)).size;
  return (
    <span className="cm-mini" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${columns || 1}, 1fr)`, gridAutoFlow: "column", gridTemplateRows: `repeat(${Math.max(1, Math.ceil(cells.length / (columns || 1)))}, 1fr)` }}>
      {cells.map((c) => <i key={c.id} className={c.birds > 0 ? c.laying ?? "" : "empty"} />)}
    </span>
  );
}
