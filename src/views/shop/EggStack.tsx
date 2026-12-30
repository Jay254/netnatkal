import HenScene from "@/views/auth/HenScene";

const MOST = 10;
const EGGS = [0, 1, 2, 3, 4, 5, 6];

/** The hen on the counter, beside a pile of egg trays: one for each tray ordered, until the pile is as high as she is. */
export default function EggStack({ trays }: { trays: number }) {
  const drawn = Math.min(MOST, Math.max(0, trays));
  return (
    <div className="sh-stack" aria-hidden="true">
      <HenScene eyesShut={false} />
      <div className="sh-trays">
        {Array.from({ length: drawn }, (_, i) => (
          <svg key={i} viewBox="0 0 240 52" style={{ zIndex: i }}>
            {EGGS.map((e) => <ellipse key={e} cx={30 + e * 30} cy="22" rx="13" ry="18" className={(e + i) % 3 ? "hen-egg" : "hen-egg hen-egg-2"} />)}
            <path d={`M9 24h6${EGGS.map(() => "q15 15 30 0").join("")}h6l-7 25q-1 3-4 3H20q-3 0-4-3z`} className="sh-tray" />
            <path d="M20 43h200" className="sh-tray-fold" />
          </svg>
        )).reverse()}
      </div>
    </div>
  );
}
