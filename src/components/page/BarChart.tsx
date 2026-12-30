import { useState } from "react";

export type Bar = { key: string; label: string; title: string; value: number };

/**
 * One amount per day as plain bars on a zero line. The value shows for the bar under the finger or focused, else for the best day.
 * Pages that use it also show the same figures as a table or as totals.
 */
export default function BarChart({ bars, label, format, tone = "green" }: { bars: Bar[]; label: string; format: (n: number) => string; tone?: "green" | "gold" }) {
  const [at, setAt] = useState<string | null>(null);
  const top = Math.max(1, ...bars.map((b) => b.value));
  const best = bars.reduce<Bar | null>((a, b) => (b.value > 0 && (!a || b.value > a.value) ? b : a), null);
  const shown = bars.find((b) => b.key === at) ?? best;
  // As many day names as fit on a phone without touching each other.
  const every = Math.ceil(bars.length / 6);
  return (
    <figure className={`bc bc-${tone}`} aria-label={label}>
      <figcaption>{shown ? <><b>{format(shown.value)}</b> <span>{shown.title}{at === null && ", the best day"}</span></> : <span>Nothing in these days yet.</span>}</figcaption>
      <div className="bc-plot" onPointerLeave={() => setAt(null)}>
        {bars.map((b) => (
          <button
            key={b.key} type="button" className={b.key === shown?.key ? "on" : ""} aria-label={`${b.title}: ${format(b.value)}`}
            onPointerEnter={() => setAt(b.key)} onFocus={() => setAt(b.key)} onBlur={() => setAt(null)} onClick={() => setAt(b.key)}
          ><i style={{ height: `${(Math.max(0, b.value) / top) * 100}%` }} /></button>
        ))}
      </div>
      <div className="bc-days" aria-hidden="true">{bars.map((b, i) => <span key={b.key}>{i % every === 0 ? b.label : ""}</span>)}</div>
    </figure>
  );
}
