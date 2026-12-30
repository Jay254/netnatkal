import { useEffect, useRef, useState, type KeyboardEvent } from "react";

export type Line = { name: string; color: string; values: number[] };
type Props = {
  label: string;
  /** One name per point: short for the axis, long for the tooltip and the table. */
  days: { short: string; long: string }[];
  lines: Line[];
  format: (n: number) => string;
  /** What one step on the axis is made of: 30 when eggs are read as trays. */
  unit?: number;
};

const H = 270, TOP = 12, BOTTOM = 28, LEFT = 46, RIGHT = 14;

/** Round steps for the axis: 1, 2 or 5 and their tens. */
function ticksFor(max: number): number[] {
  const rough = Math.max(1, max) / 4;
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, ([1, 2, 5, 10].find((n) => n * ten >= rough) ?? 10) * ten);
  return Array.from({ length: Math.ceil(Math.max(1, max) / step) + 1 }, (_, i) => i * step);
}
const short = (n: number) => (n >= 1_000_000 ? `${n / 1_000_000}M` : n >= 10_000 ? `${n / 1000}k` : n.toLocaleString("en-KE"));

/** A smooth line that never swings above or below its points (monotone cubic), so it shows no figure that wasn't there. */
function curve(points: [number, number][]): string {
  if (points.length < 2) return points.length ? `M${points[0][0]} ${points[0][1]}` : "";
  const slope = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const at = points.map((_, i) => {
    const a = slope[i - 1], b = slope[i];
    if (a === undefined) return b;
    if (b === undefined) return a;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return points.slice(1).reduce((d, [x, y], i) => {
    const [px, py] = points[i];
    const third = (x - px) / 3;
    return `${d}C${px + third} ${py + at[i] * third} ${x - third} ${y - at[i + 1] * third} ${x} ${y}`;
  }, `M${points[0][0]} ${points[0][1]}`);
}

/** One or two things per day as lines, with the figures of the day under the finger, mouse or arrow keys. */
export default function LineChart({ label, days, lines, format, unit = 1 }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  const ticks = ticksFor(Math.max(0, ...lines.flatMap((l) => l.values)) / unit);
  const top = ticks[ticks.length - 1] * unit;
  const last = Math.max(1, days.length - 1);
  const x = (i: number) => LEFT + (i / last) * (width - LEFT - RIGHT);
  const y = (n: number) => TOP + (1 - Math.max(0, n) / top) * (H - TOP - BOTTOM);
  const every = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor((width - LEFT) / 62))));
  const day = at === null ? undefined : days[at];

  const point = (clientX: number) => {
    const { left } = box.current!.getBoundingClientRect();
    setAt(Math.min(last, Math.max(0, Math.round(((clientX - left - LEFT) / (width - LEFT - RIGHT)) * last))));
  };
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === "Escape") setAt(null);
    if (!step) return;
    e.preventDefault();
    setAt((n) => Math.min(last, Math.max(0, (n ?? (step > 0 ? -1 : days.length)) + step)));
  };

  return (
    <div
      ref={box} className="lc" style={{ height: H }} tabIndex={0} role="group" aria-label={`${label}. Use the left and right arrow keys to read each day.`}
      onKeyDown={keys} onBlur={() => setAt(null)} onPointerMove={(e) => point(e.clientX)} onPointerDown={(e) => point(e.clientX)} onPointerLeave={() => setAt(null)}
    >
      {width > 0 && (
        <svg width={width} height={H} aria-hidden="true">
          {ticks.map((t) => (
            <g key={t}>
              <path d={`M${LEFT} ${y(t * unit)}H${width - RIGHT}`} className={t === 0 ? "lc-base" : "lc-grid"} />
              <text x={LEFT - 10} y={y(t * unit) + 4} textAnchor="end">{short(t)}</text>
            </g>
          ))}
          {days.map((d, i) => (last - i) % every === 0 && <text key={d.long} x={x(i)} y={H - 8} textAnchor={i === last ? "end" : i === 0 ? "start" : "middle"}>{d.short}</text>)}
          {at !== null && <path d={`M${x(at)} ${TOP}V${H - BOTTOM}`} className="lc-cursor" />}
          {lines.map((l) => <path key={l.name} d={`${curve(l.values.map((v, i) => [x(i), y(v)]))}L${x(l.values.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill={l.color} opacity=".09" />)}
          {lines.map((l) => <path key={l.name} d={curve(l.values.map((v, i) => [x(i), y(v)]))} stroke={l.color} className="lc-line" />)}
          {at !== null && lines.map((l) => <circle key={l.name} cx={x(at)} cy={y(l.values[at])} r="5" fill={l.color} className="lc-dot" />)}
        </svg>
      )}
      {day && at !== null && (
        <div className="lc-tip" style={x(at) > width / 2 ? { right: width - x(at) + 12 } : { left: x(at) + 12 }} role="status">
          <b>{day.long}</b>
          {lines.map((l) => <p key={l.name}><i style={{ background: l.color }} />{l.name}<strong>{format(l.values[at])}</strong></p>)}
        </div>
      )}
      {/* In a box: a table itself never shrinks to the hidden size, and would make the page wider */}
      <div className="sr-only">
        <table>
          <caption>{label}</caption>
          <thead><tr><th>Day</th>{lines.map((l) => <th key={l.name}>{l.name}</th>)}</tr></thead>
          <tbody>{days.map((d, i) => <tr key={d.long}><th>{d.long}</th>{lines.map((l) => <td key={l.name}>{format(l.values[i])}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
