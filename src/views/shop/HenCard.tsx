import type { ReactNode } from "react";
import HenScene from "@/views/auth/HenScene";

/** A form with the hen sitting on top of it. She looks away while a PIN is typed. */
export default function HenCard({ eyesShut, children }: { eyesShut: boolean; children: ReactNode }) {
  return (
    <div className="sh-perched">
      <HenScene eyesShut={eyesShut} />
      <section className="sh-card">{children}</section>
    </div>
  );
}
