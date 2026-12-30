"use client";
import type { ReactNode } from "react";
import { ReceiptText, UserRound } from "lucide-react";
import { CustomerProvider, useCustomer } from "@/context/session";
import { COMPANY } from "@shared/brand";
import FarmMark from "@/components/FarmMark";
import { Link } from "@/lib/router";
import { usePageFrame } from "./usePageFrame";

function Frame({ children }: { children: ReactNode }) {
  usePageFrame();
  const { user, status } = useCustomer();
  return (
    <div className="sh">
      <header className="sh-top">
        <Link to="/" className="sh-brand"><FarmMark size={48} /> {COMPANY}</Link>
        {status !== "loading" && (
          <nav className="sh-nav" aria-label="Your account">
            {user && <Link to="/orders" className="sh-me"><ReceiptText size={20} aria-hidden="true" /> Orders</Link>}
            <Link to={user ? "/account" : "/signin"} className={`sh-me${user ? " mine" : ""}`} aria-label={user ? `${user.name.split(" ")[0]}, your details` : undefined}><UserRound size={20} aria-hidden="true" /> <span>{user ? user.name.split(" ")[0] : "Sign in"}</span></Link>
          </nav>
        )}
      </header>
      <main className="sh-main">{children}</main>
      <footer className="sh-foot"><Link to="/privacy">Privacy</Link><Link to="/farm">Farm staff</Link></footer>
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
