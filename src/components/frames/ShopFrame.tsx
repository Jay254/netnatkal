"use client";
import type { ReactNode } from "react";
import { ReceiptText, UserRound } from "lucide-react";
import { CustomerProvider, useCustomer } from "@/context/session";
import { COMPANY } from "@shared/brand";
import FarmMark from "@/components/FarmMark";
import { Link } from "@/lib/router";
import { usePageFrame } from "./usePageFrame";

const BAR = "mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3 px-5 sm:px-8 lg:px-12";
/** Two halves of one pill: the white half is the main one. */
const HALF = "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 font-medium max-[360px]:px-3 transition active:scale-95";
const PARTS = [["/", "Home"], ["/#how", "How it works"], ["/#questions", "Questions"], ["/#order", "Order eggs"]];
/** The form pieces (styles/forms.css) are shared with the staff side; here their buttons are pills and circles, on warm lines. */
const FORMS = "[&_.f-btn]:rounded-full [&_.f-step]:rounded-full [&_.f-step]:bg-white [&_.f-btn:active:not(:disabled)]:scale-95 [&_.f-step:active:not(:disabled)]:scale-95 [&_.f-hint]:text-shop-brown [&_.pill]:text-[14.5px] [&_.pill-amber]:text-[#7A4B00] [&_.pill-gray]:text-[#4A4A42]";
const FOCUS = "[--focus:theme(colors.shop.ink)] [&_a:focus-visible]:[outline:3px_solid_var(--focus)] [&_a:focus-visible]:outline-offset-2";

function Frame({ children }: { children: ReactNode }) {
  const path = usePageFrame();
  const { user, status } = useCustomer();
  // The first page has bands across the whole screen. The others are one narrow column.
  const home = path === "/";
  const column = home ? "" : `mx-auto gap-5 px-5 py-8 print:max-w-none print:p-0 ${path === "/privacy" ? "max-w-[720px]" : "max-w-[520px]"}`;
  return (
    <div className={`grid min-h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto] tracking-[-.01em] print:bg-white ${home ? "bg-white text-coal [--f-line:#8A8A8A] [&_.f-btn-main:hover]:bg-coal-soft [&_.f-btn-main]:border-coal [&_.f-btn-main]:bg-coal [&_.f-choice.on]:border-coal [&_.f-choice.on]:bg-coal [&_.f-choice.on]:shadow-none" : "bg-cream text-shop-ink [--f-line:theme(colors.shop.field)]"} ${FORMS} ${FOCUS}`}>
      <header className={`relative z-[2] print:hidden ${home ? "bg-snow" : "bg-white shadow-nav"}`}>
        <div className={`${BAR} min-h-[72px] py-2.5 lg:grid lg:min-h-24 lg:grid-cols-[1fr_auto_1fr]`}>
          <Link to="/" className="flex min-h-12 items-center gap-2.5 font-display text-[17px] font-bold leading-[1.15] sm:text-xl"><FarmMark size={48} /> {COMPANY}</Link>
          <nav aria-label="On the first page" className="hidden gap-5 lg:flex xl:gap-10">{PARTS.map(([href, label]) => <a key={href} href={href} className="inline-flex min-h-11 min-w-11 items-center justify-center text-[15.5px] font-medium hover:text-brand-comb">{label}</a>)}</nav>
          {status !== "loading" && (
            <nav className="flex shrink-0 rounded-full border border-coal/5 bg-blush p-1 lg:justify-self-end" aria-label="Your account">
              {user && <Link to="/orders" className={HALF}><ReceiptText size={20} aria-hidden="true" /> Orders</Link>}
              <Link to={user ? "/account" : "/signin"} className={`${HALF} bg-white shadow-sm${user ? " max-[480px]:w-11 max-[480px]:px-0" : ""}`} aria-label={user ? `${user.name.split(" ")[0]}, your details` : undefined}><UserRound size={20} aria-hidden="true" /> <span className={user ? "max-[480px]:hidden" : ""}>{user ? user.name.split(" ")[0] : "Sign in"}</span></Link>
              {!user && <Link to="/signup" className={`${HALF} max-[420px]:hidden`}>Sign up</Link>}
            </nav>
          )}
        </div>
      </header>
      <main className={`grid w-full grid-cols-[minmax(0,1fr)] content-start ${column}`}>{children}</main>
      {!home && <footer className="bg-coal-deep text-white [--focus:#fff] print:hidden">
        <div className={`${BAR} py-3 font-semibold [&>a]:inline-flex [&>a]:min-h-11 [&>a]:items-center`}><Link to="/privacy">Privacy</Link><Link to="/farm">Farm staff</Link></div>
      </footer>}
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
