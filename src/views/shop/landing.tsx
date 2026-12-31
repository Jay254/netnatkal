import type { ReactNode } from "react";
import Image from "next/image";
import { ArrowRight, Phone } from "lucide-react";
import { COMPANY } from "@shared/brand";
import FarmMark from "@/components/FarmMark";
import { Link } from "@/lib/router";
import { spokenPhone } from "./phone";

/* The pieces of the first page. Sizes are measured from the owner's design, which is 1440px wide. */

export const BAND = "mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12";
export type Business = { name: string; phone: string | null; location: string | null };

export function Photo({ name, alt = "", sizes, className = "", first }: { name: string; alt?: string; sizes: string; className?: string; first?: boolean }) {
  return <Image draggable={false} src={`/photos/${name}.jpg`} alt={alt} fill sizes={sizes} priority={first} className={`object-cover ${className}`} />;
}

export const Eyebrow = ({ children, light }: { children: ReactNode; light?: boolean }) => <p className={`text-[13px] font-semibold uppercase leading-none tracking-[.04em] ${light ? "text-white/70" : "text-brand-comb"}`}>{children}</p>;
export const BigHeading = ({ id, children, className = "" }: { id?: string; children: ReactNode; className?: string }) => <h2 id={id} className={`text-balance font-display text-[34px] font-semibold leading-[1.18] tracking-[-.025em] lg:text-[48px] lg:leading-[58px] ${className}`}>{children}</h2>;

const PILLS = { white: "bg-white text-coal hover:bg-blush", dark: "bg-coal text-white hover:bg-coal-soft", clear: "text-white hover:bg-white/15" };
/** A pill that leads somewhere, with an arrow (or another picture) in a circle at its end. */
export function PillLink({ href, look, children, icon }: { href: string; look: keyof typeof PILLS; children: ReactNode; icon?: ReactNode }) {
  return (
    <a href={href} className={`inline-flex min-h-[52px] items-center gap-4 whitespace-nowrap rounded-full py-2 pl-7 pr-2 text-[16px] font-medium transition active:scale-95 ${PILLS[look]}`}>
      {children}<span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-white text-coal">{icon ?? <ArrowRight size={18} />}</span>
    </a>
  );
}

export function PhotoCard({ photo, title, children, raised }: { photo: string; title: string; children: ReactNode; raised?: boolean }) {
  return (
    <li className={`relative flex min-h-[460px] items-end overflow-hidden rounded-2xl p-2.5 pb-3.5 lg:min-h-[552px] ${raised ? "lg:-translate-y-9" : ""}`}>
      <Photo name={photo} sizes="(min-width: 1024px) 430px, 100vw" />
      <div className="relative w-full rounded-lg bg-white p-4 pb-5 lg:min-h-[199px] lg:pt-6"><h3 className="font-display text-[22px] font-semibold leading-tight tracking-[-.015em]">{title}</h3><p className="mt-3.5 text-[16.5px] leading-[27px] text-coal/70">{children}</p></div>
    </li>
  );
}

export function NumberedStep({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="grid min-h-16 grid-cols-[64px_minmax(0,1fr)] items-center gap-[18px]">
      <span aria-hidden="true" className="relative grid size-16 place-items-center rounded-full border border-white/15 text-[14px] text-white/80">
        0{n}
        {n === 1 && <svg viewBox="0 0 64 64" className="absolute -inset-px size-16"><path d="M32 1a31 31 0 0 1 22 53" className="fill-none stroke-brand-comb stroke-2" /></svg>}
      </span>
      <div><h3 className="text-[18px] font-semibold leading-snug">{title}</h3><p className="mt-1 text-[15px] leading-snug text-white/65">{children}</p></div>
    </li>
  );
}

export function FactRow({ n, about, title, children, first }: { n: number; about: string; title: string; children: ReactNode; first?: boolean }) {
  return (
    <li className={`grid gap-3 px-5 py-6 lg:min-h-[151px] lg:grid-cols-[35.2%_27.5%_minmax(0,1fr)] lg:items-center lg:gap-0 lg:px-0 lg:py-0 ${first ? "bg-coal-soft" : "border-b border-white/10"}`}>
      <div className="lg:pl-8"><p className="text-[15px] text-white/60">0{n} / {about}</p><h3 className="mt-3 font-display text-[24px] font-medium leading-tight tracking-[-.01em]">{title}</h3></div>
      <p className="max-w-[420px] text-[16px] leading-[27px] text-white/65 lg:col-start-3 lg:ml-[42px] lg:mr-5">{children}</p>
    </li>
  );
}

const FOOT_LINK = "inline-flex min-h-11 items-center text-white/70 hover:text-white";
export function BigFooter({ business }: { business?: Business }) {
  return (
    <footer role="contentinfo" className="bg-coal-deep text-white [--focus:#fff]">
      <div className="mx-auto w-full max-w-[1440px] px-5 pb-10 pt-14 sm:px-8 lg:px-[82px] lg:pb-[72px] lg:pt-20">
        <div className="grid gap-12 lg:min-h-[260px] lg:grid-cols-[minmax(0,1fr)_374px_146px] lg:gap-0">
          <p className="max-w-[10.5em] text-balance font-display text-[40px] font-medium leading-[1.3] tracking-[-.025em] lg:text-[56px] lg:leading-[73px]">Farm eggs from Chematich, by the tray.</p>
          <div>
            <h2 className="text-[16px] font-semibold">The farm</h2>
            <p className="mt-6 font-semibold">{business?.name ?? COMPANY}</p>
            {business?.location && <p className="mt-1 max-w-[270px] leading-relaxed text-white/70">{business.location}</p>}
          </div>
          <nav aria-label="More pages">
            <h2 className="text-[16px] font-semibold">Pages</h2>
            <ul className="mt-3"><li><a className={FOOT_LINK} href="#order">Order eggs</a></li><li><Link className={FOOT_LINK} to="/orders">Your orders</Link></li><li><Link className={FOOT_LINK} to="/privacy">Privacy</Link></li><li><Link className={FOOT_LINK} to="/farm">Farm staff</Link></li></ul>
          </nav>
        </div>
        <div className="mt-12 flex flex-col gap-8 border-b border-white/10 pb-7 sm:flex-row sm:items-center sm:justify-between lg:mt-[60px]">
          <p className="flex items-center gap-3 font-display text-[24px] font-bold tracking-[-.02em]"><FarmMark size={52} /> {COMPANY}</p>
          {business?.phone && (
            <div className="flex w-full items-center justify-between gap-3 whitespace-nowrap border-b border-white/25 pb-3.5 sm:w-[410px]">
              <span className="text-[17px] text-white/80 sm:text-[19px]">{spokenPhone(business.phone)}</span>
              <a href={`tel:${business.phone}`} className="inline-flex min-h-[50px] items-center gap-2 rounded-full bg-white px-5 font-semibold sm:px-6 text-coal transition hover:bg-blush active:scale-95"><Phone size={17} aria-hidden="true" /> Call the farm</a>
            </div>
          )}
        </div>
        <p className="mt-9 text-[14.5px] text-white/60">© {COMPANY}</p>
      </div>
    </footer>
  );
}
