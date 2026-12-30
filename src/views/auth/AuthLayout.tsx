import type { ReactNode } from "react";
import { COMPANY } from "@shared/brand";
import FarmMark from "@/components/FarmMark";
import HenScene from "@/views/auth/HenScene";

const Cloud = ({ n }: { n: number }) => <svg className={`lg-cloud lg-cloud-${n}`} viewBox="0 0 120 56" aria-hidden="true"><path d="M22 54a18 18 0 0 1 3-36 26 26 0 0 1 48-6 21 21 0 0 1 28 19 12 12 0 0 1-2 23z" /></svg>;

/** The farm on one half of the screen, a form on the other. Used by sign-in and password reset. */
export default function AuthLayout({ children, eyesShut = false }: { children: ReactNode; eyesShut?: boolean }) {
  return (
    <div className="lg">
      <div className="lg-wrap">
        <div className="lg-card">
          <section className="lg-farm">
            <div className="lg-brand"><FarmMark size={64} /><div><p className="lg-name">{COMPANY}</p><p className="lg-tag">Chicken management</p></div></div>
            <Cloud n={1} /><Cloud n={2} /><Cloud n={3} />
            <HenScene eyesShut={eyesShut} />
          </section>
          <main className="lg-side"><div className="lg-form">{children}</div></main>
        </div>
      </div>
    </div>
  );
}
