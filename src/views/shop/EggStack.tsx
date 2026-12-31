import HenScene from "@/views/auth/HenScene";

const MOST = 10;
const EGGS = [0, 1, 2, 3, 4, 5, 6];

/** The hen on the counter, beside a pile of egg trays: one for each tray ordered, until the pile is as high as she is. */
export default function EggStack({ trays }: { trays: number }) {
  const drawn = Math.min(MOST, Math.max(0, trays));
  return (
    <div aria-hidden="true" className="flex items-end justify-center gap-[5%] lg:min-h-[340px] lg:justify-end lg:self-end [&>.hen]:-mb-1 [&>.hen]:min-w-0 [&>.hen]:max-w-[230px] [&>.hen]:shrink-0 [&>.hen]:basis-[46%] lg:[&>.hen]:max-w-[330px] lg:[&>.hen]:basis-[58%]">
      <HenScene eyesShut={false} />
      <div className="min-w-0 max-w-[190px] shrink-0 basis-[38%]">
        {/* The newest tray is on top, and always covers the eggs below it. */}
        {Array.from({ length: drawn }, (_, i) => (
          <svg key={i} viewBox="0 0 240 52" style={{ zIndex: i }} className="relative -mt-[13.5%] block w-full animate-tray-drop first:mt-0 motion-reduce:animate-none">
            {EGGS.map((e) => <ellipse key={e} cx={30 + e * 30} cy="22" rx="13" ry="18" className={(e + i) % 3 ? "hen-egg" : "hen-egg hen-egg-2"} />)}
            <path d={`M9 24h6${EGGS.map(() => "q15 15 30 0").join("")}h6l-7 25q-1 3-4 3H20q-3 0-4-3z`} className="fill-shop-tray" />
            <path d="M20 43h200" className="fill-none stroke-shop-fold stroke-[3] [stroke-linecap:round]" />
          </svg>
        )).reverse()}
      </div>
    </div>
  );
}
