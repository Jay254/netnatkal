import type { ReactNode } from "react";
import { MapPin } from "lucide-react";

/* The customer side's few building blocks, in Tailwind. The rules behind them are in DESIGN.md. */

/** Lines the first page's bands up with each other: one column, then the full width on a computer. */
export const WIDE = "mx-auto w-full max-w-xl px-5 lg:max-w-[1120px]";

export function ShopCard({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return <section aria-label={label} className={`relative z-[1] grid grid-cols-[minmax(0,1fr)] gap-5 rounded-xl bg-white p-5 shadow-card sm:p-7 ${className}`}>{children}</section>;
}

export const Title = ({ children }: { children: ReactNode }) => <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-.01em] text-brand">{children}</h1>;
export const Heading = ({ children }: { children: ReactNode }) => <h2 className="font-display text-xl font-semibold leading-snug tracking-[-.01em]">{children}</h2>;
export const Soft = ({ children }: { children: ReactNode }) => <p className="leading-normal text-shop-brown">{children}</p>;

/** How many eggs, and what they cost together. */
export function OrderTotal({ eggs, total, className = "", live }: { eggs: string; total: number; className?: string; live?: boolean }) {
  return (
    <p data-testid="order-total" aria-live={live ? "polite" : undefined} className={`flex items-baseline justify-between gap-3 border-t border-shop-line pt-3 ${className}`}>
      <span>{eggs}</span><b className="whitespace-nowrap font-display text-[28px] font-semibold leading-tight tracking-[-.02em]">KES {total.toLocaleString("en-KE")}</b>
    </p>
  );
}

export const FarmPlace = ({ location }: { location: string }) => (
  <p className="flex items-start gap-2 border-t border-shop-line pt-4 leading-snug text-shop-brown"><MapPin size={20} aria-hidden="true" className="shrink-0" /> {location}</p>
);
