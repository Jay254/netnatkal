import type { ReactNode } from "react";
import HenScene from "@/views/auth/HenScene";

/** The farm on one side, a form on the other. Used by sign-in and password reset. */
export default function AuthLayout({ children, eyesShut = false }: { children: ReactNode; eyesShut?: boolean }) {
  return (
    <div className="lg">
      <section className="lg-farm">
        <p className="lg-name">Natnate<br />Limited</p>
        <p className="lg-tag">Chicken management</p>
        <HenScene eyesShut={eyesShut} />
      </section>
      <main className="lg-side">
        <div className="lg-form">{children}</div>
      </main>
    </div>
  );
}
