"use client";
import type { ReactNode } from "react";
import { ReceiptText, UserRound } from "lucide-react";
import { CustomerProvider, useCustomer } from "@/context/session";
import { COMPANY } from "@shared/brand";
import FarmMark from "@/components/FarmMark";
import { Link } from "@/lib/router";
import { usePageFrame } from "./usePageFrame";

const BAR = "mx-auto flex w-full max-w-[1120px] items-center justify-between gap-3 px-5";
const PILL = "inline-flex min-h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-shop-ink px-[18px] font-semibold transition hover:bg-shop-ink/5 active:scale-95";
/** The form pieces (styles/forms.css) are shared with the staff side; here their buttons are pills and circles, on warm lines. */
const FORMS = "[--f-line:theme(colors.shop.field)] [&_.f-btn]:rounded-full [&_.f-step]:rounded-full [&_.f-step]:bg-white [&_.f-btn:active:not(:disabled)]:scale-95 [&_.f-step:active:not(:disabled)]:scale-95 [&_.f-hint]:text-shop-brown [&_.pill]:text-[14.5px] [&_.pill-amber]:text-[#7A4B00] [&_.pill-gray]:text-[#4A4A42]";
const FOCUS = "[--focus:theme(colors.shop.ink)] [&_a:focus-visible]:[outline:3px_solid_var(--focus)] [&_a:focus-visible]:outline-offset-2";

function Frame({ children }: { children: ReactNode }) {
  const path = usePageFrame();
  const { user, status } = useCustomer();
  // The first page has bands across the whole screen. The others are one narrow column.
  const column = path === "/" ? "" : `mx-auto gap-5 px-5 py-8 print:max-w-none print:p-0 ${path === "/privacy" ? "max-w-[720px]" : "max-w-[520px]"}`;
  return (
    <div className={`grid min-h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto] bg-cream tracking-[-.01em] text-shop-ink print:bg-white ${FORMS} ${FOCUS}`}>
      <header className="relative z-[2] bg-white shadow-nav print:hidden">
        <div className={`${BAR} min-h-16 py-2 lg:min-h-20`}>
          <Link to="/" className="flex min-h-12 items-center gap-2.5 font-display text-[17px] font-bold leading-[1.15] sm:text-xl"><FarmMark size={48} /> {COMPANY}</Link>
          {status !== "loading" && (
            <nav className="flex gap-2" aria-label="Your account">
              {user && <Link to="/orders" className={PILL}><ReceiptText size={20} aria-hidden="true" /> Orders</Link>}
              <Link to={user ? "/account" : "/signin"} className={`${PILL}${user ? " max-[480px]:w-12 max-[480px]:px-0" : ""}`} aria-label={user ? `${user.name.split(" ")[0]}, your details` : undefined}><UserRound size={20} aria-hidden="true" /> <span className={user ? "max-[480px]:hidden" : ""}>{user ? user.name.split(" ")[0] : "Sign in"}</span></Link>
            </nav>
          )}
        </div>
      </header>
      <main className={`grid w-full grid-cols-[minmax(0,1fr)] content-start ${column}`}>{children}</main>
      <footer className="border-t border-white/15 bg-brand-deep text-white [--focus:#fff] print:hidden">
        <div className={`${BAR} py-3 font-semibold [&>a]:inline-flex [&>a]:min-h-11 [&>a]:items-center`}><Link to="/privacy">Privacy</Link><Link to="/farm">Farm staff</Link></div>
      </footer>
    </div>
  );
}

/** The customer side. It must never look like, or link into, the farm's own pages beyond the staff sign-in. */
export default function ShopFrame({ children }: { children: ReactNode }) {
  return (
    <CustomerProvider>
      <Frame>{children}</Frame>
    </CustomerProvider>
  );
}
