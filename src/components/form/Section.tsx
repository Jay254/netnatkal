import { use, useEffect, useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { SheetSteps } from "./sheet-close";

/** A titled part of a form, and a numbered step at the top of its sheet. `done`: everything it needs is filled in, or "auto" when it starts out that way. */
export default function Section({ icon: Icon, title, step = title, done, children }: { icon: LucideIcon; title: string; step?: string; done: boolean | "auto"; children: ReactNode }) {
  const id = useId();
  const report = use(SheetSteps)?.report;
  useEffect(() => { report?.(id, { label: step, done: done !== false, auto: done === "auto" }); }, [report, id, step, done]);
  useEffect(() => () => report?.(id, null), [report, id]);
  return (
    <section className="fm-section" data-section={id} aria-labelledby={`${id}-name`}>
      <h3 className="fm-section-title" id={`${id}-name`}><span className="fm-section-icon" aria-hidden="true"><Icon size={17} /></span>{title}</h3>
      <div className="f-section-body">{children}</div>
    </section>
  );
}
