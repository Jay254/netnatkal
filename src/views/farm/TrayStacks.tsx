const HIGH = 5;
const MOST = 15;
const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

/** The store's trays as stacks. One drawn tray stands for `each` real ones, so the picture never lies about how full it is. */
export default function TrayStacks({ trays }: { trays: number }) {
  const each = STEPS.find((n) => trays / n <= MOST) ?? Math.ceil(trays / MOST);
  const drawn = Math.ceil(trays / each);
  return (
    <figure className="ts">
      <svg viewBox="0 0 252 132" aria-hidden="true">
        <path d="M4 126h244" className="ts-floor" />
        {[0, 1, 2].map((stack) => {
          const high = Math.min(HIGH, Math.max(0, drawn - stack * HIGH));
          const x = 10 + stack * 80;
          if (!high) return <rect key={stack} x={x + 4} y="110" width="64" height="14" rx="4" className="ts-space" />;
          return (
            <g key={stack}>
              {Array.from({ length: high }, (_, i) => (
                <g key={i} transform={`translate(${x} ${108 - i * 20})`}>
                  {[0, 1, 2, 3, 4].map((e) => <ellipse key={e} cx={12 + e * 12} cy="2" rx="5.4" ry="7.5" className={(e + i + stack) % 3 ? "ts-egg" : "ts-egg pale"} />)}
                  <path d="M1 3h70l-4 13q-.6 2-3 2H8q-2.4 0-3-2z" className={i % 2 ? "ts-tray" : "ts-tray dark"} />
                </g>
              ))}
            </g>
          );
        })}
      </svg>
      <figcaption>{trays === 0 ? "No full trays yet" : each === 1 ? "Every tray in the store" : `Each tray drawn is ${each} trays`}</figcaption>
    </figure>
  );
}
