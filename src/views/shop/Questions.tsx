import { useState } from "react";
import { ArrowLeft, ArrowRight, Quote } from "lucide-react";
import { BigHeading, Eyebrow, Photo, PillLink } from "./landing";

/** Kenya's outline: degrees east of 33.9 and south of 5 north, times 100. */
const KENYA = "10,75 50,40 140,0 190,20 230,55 300,55 420,140 480,140 560,160 595,116 690,75 730,108 800,102 708,222 709,586 770,668 700,708 640,757 620,828 590,868 570,935 530,968 387,868 380,810 17,606 0,595 0,489 28,450 77,382 114,310 70,195 60,145";
/** Round photos around the question on wide screens: from the left and top of a 1440px page, and how wide. */
const ROUND = [["eggs-three", 337, 459, 52], ["hen", 184, 631, 54], ["eggs-straw", 252, 855, 96], ["eggs-mixed", 1111, 491, 66], ["eggs-three", 1292, 627, 56], ["hen", 1190, 783, 66]] as const;
const ARROW = "grid size-16 place-items-center rounded-full bg-white shadow-[0_4px_18px_rgba(0,0,0,.1)] transition hover:bg-blush active:scale-95";

/** What customers ask, one at a time. These are the farm's own answers: real customers' words go here only when we have them. */
export default function Questions({ mpesa, minutes }: { mpesa: boolean; minutes: number }) {
  const [at, setAt] = useState(0);
  const all = [
    { ask: "When do I pay for my eggs?", answer: `When you collect them, in cash or by M-Pesa at the farm.${mpesa ? ` You can also pay by M-Pesa when you order. You then have ${minutes} minutes to pay.` : ""}` },
    { ask: "Do I need an account to order?", answer: "Yes. It takes your name, your phone number and a 6-number PIN. You use it to see your orders." },
    { ask: "What if I can't come in time?", answer: "An order you pay for at the farm is kept until the end of the next day. After that the eggs go back on sale, and you can order again." },
  ];
  const go = (by: number) => setAt((at + by + all.length) % all.length);
  return (
    <section id="questions" aria-labelledby="questions-title" className="relative scroll-mt-4 overflow-hidden bg-white lg:min-h-[1097px]">
      <svg aria-hidden="true" viewBox="0 0 800 970" className="absolute bottom-[4%] left-1/2 h-[64%] -translate-x-1/2">
        <defs><pattern id="dots" width="17" height="17" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="3" className="fill-brand-comb/20" /></pattern></defs>
        <polygon points={KENYA} fill="url(#dots)" />
      </svg>
      <div aria-hidden="true" className="absolute inset-y-0 left-1/2 hidden w-[1440px] -translate-x-1/2 xl:block">
        {ROUND.map(([name, left, top, width]) => <span key={`${left}`} className="absolute -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full" style={{ left, top, width, height: width }}><Photo name={name} sizes="96px" /></span>)}
      </div>
      <div className="relative mx-auto grid max-w-[820px] justify-items-center px-5 py-20 text-center lg:pb-0 lg:pt-[85px]">
        <Eyebrow>Questions</Eyebrow>
        <BigHeading id="questions-title" className="mt-7 max-w-[13em]">What people ask before they order</BigHeading>
        <p className="mt-5 max-w-[640px] text-balance text-[17px] leading-[27px] text-coal/70">Short answers about paying, your account and collecting. If yours is not here, call the farm.</p>
        <div className="mt-9"><PillLink href="#order" look="dark">Order eggs</PillLink></div>
        <span className="relative mt-11 size-[121px] overflow-hidden rounded-full"><Photo name="hen" sizes="121px" /></span>
        <div aria-live="polite" className="mt-9 grid w-full content-start justify-items-center sm:min-h-[165px]">
          <h3 className="flex items-start justify-center gap-5 font-display text-[22px] font-semibold leading-[33px]"><Quote size={26} aria-hidden="true" className="mt-0.5 shrink-0 rotate-180 fill-coal max-sm:hidden" />{all[at].ask}<Quote size={26} aria-hidden="true" className="mt-0.5 shrink-0 fill-coal max-sm:hidden" /></h3>
          <p className="mt-4 max-w-[560px] text-balance text-[18px] leading-[30px] text-coal/80 max-sm:min-h-[150px]">{all[at].answer}</p>
        </div>
        <div className="mt-5 flex gap-[27px]">
          <button type="button" aria-label="Question before" className={ARROW} onClick={() => go(-1)}><ArrowLeft size={20} /></button>
          <button type="button" aria-label="Next question" className={ARROW} onClick={() => go(1)}><ArrowRight size={20} /></button>
        </div>
      </div>
    </section>
  );
}
