import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, X, type LucideIcon } from "lucide-react";
import { SheetClose, SheetSteps, type Step } from "./sheet-close";

/**
 * The card every form opens in: icon, name, numbered steps with a progress bar, a scrolling body and the buttons below.
 * The steps are the <Section>s of the form inside; with fewer than two there are none to show.
 * The browser handles focus and Escape.
 */
export default function Sheet({ icon: Icon, title, about, onClose, onBack, children }: { icon?: LucideIcon; title: string; about?: string; onClose: () => void; onBack?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [reported, setSteps] = useState<Step[]>([]);
  const nav = useRef<HTMLElement>(null);
  const [footer, setFooter] = useState<HTMLElement | null>(null);
  const [reading, setReading] = useState<string>();
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      dialog?.close();
    };
  }, []);

  const sections = () => [...(body.current?.querySelectorAll<HTMLElement>("[data-section]") ?? [])];
  const report = useCallback((stepId: string, step: Omit<Step, "id"> | null) => {
    const order = [...(body.current?.querySelectorAll<HTMLElement>("[data-section]") ?? [])].map((el) => el.dataset.section);
    setSteps((all) => [...all.filter((s) => s.id !== stepId), ...(step ? [{ id: stepId, ...step }] : [])].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)));
  }, []);
  const answered = reported.every((s) => s.done);
  const steps = reported.map((s) => (s.auto ? { ...s, done: answered } : s));
  const stepped = steps.length > 1;
  const done = steps.filter((s) => s.done).length;
  const percent = stepped ? Math.round((done / steps.length) * 100) : null;
  const active = steps.some((s) => s.id === reading) ? reading : steps[0]?.id;
  const info = useMemo(() => ({ title, percent, footer, report }), [title, percent, footer, report]);

  // On a phone the steps are wider than the card: keep the current one in sight.
  useEffect(() => {
    const bar = nav.current;
    const step = bar?.querySelector<HTMLElement>("[aria-current]");
    if (bar && step) bar.scrollLeft += step.getBoundingClientRect().left - bar.getBoundingClientRect().left - 40;
  }, [active]);

  /** The step being read is the last one whose heading has reached the top, or the very last at the end of the form. */
  const follow = () => {
    const el = body.current;
    if (!el || !stepped) return;
    const top = el.getBoundingClientRect().top + 60;
    const all = sections();
    const atEnd = el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
    setReading((atEnd ? all.at(-1) : all.findLast((s) => s.getBoundingClientRect().top <= top) ?? all[0])?.dataset.section);
  };
  const goTo = (stepId: string) => {
    const el = body.current;
    const section = sections().find((s) => s.dataset.section === stepId);
    if (!el || !section) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollTop + section.getBoundingClientRect().top - el.getBoundingClientRect().top, behavior: still ? "auto" : "smooth" });
    setReading(stepId);
  };

  return (
    <dialog
      ref={ref} className="f-sheet" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}
      // Only a press that starts on the dark area itself; a form is never lost by a slip while typing.
      onPointerDown={(e) => { if (e.target === e.currentTarget && !e.currentTarget.querySelector("form")) onClose(); }}
    >
      <header className="fm-head">
        <div className="fm-head-row">
          {onBack && <button type="button" className="f-close" onClick={onBack} aria-label="Back"><ArrowLeft aria-hidden="true" /></button>}
          {Icon && !onBack && <span className="fm-head-icon" aria-hidden="true"><Icon size={22} /></span>}
          <div className="fm-head-text"><h2 id={id}>{title}</h2><p>{about && (/[.?!]$/.test(about) ? about : `${about}.`)} <span className="f-req-note">Fields marked <span className="fm-req">*</span> are required.</span></p></div>
          <button type="button" className="f-close" onClick={onClose} aria-label="Close"><X aria-hidden="true" /></button>
        </div>
        {stepped && (
          <>
            <nav className="fm-steps" ref={nav} aria-label="Parts of this form">
              {steps.map((s, i) => (
                <button key={s.id} type="button" className={`fm-step${s.id === active ? " active" : ""}${s.done ? " done" : ""}`} aria-current={s.id === active ? "step" : undefined} onClick={() => goTo(s.id)}>
                  <span className="fm-step-num" aria-hidden="true">{s.done && s.id !== active ? <Check size={13} strokeWidth={3} /> : i + 1}</span>{s.label}{s.done && <span className="sr-only"> (complete)</span>}
                </button>
              ))}
            </nav>
            <div className="fm-progress">
              <span className="fm-progress-track" aria-hidden="true"><span className="fm-progress-fill" style={{ width: `${percent}%` }} /></span>
              <span className="fm-progress-text">{done} of {steps.length} complete</span>
            </div>
          </>
        )}
      </header>
      <div className="f-sheet-body scroll-thin" ref={body} onScroll={follow}><SheetClose value={onClose}><SheetSteps value={info}>{children}</SheetSteps></SheetClose></div>
      <footer className="f-foot" ref={setFooter} />
    </dialog>
  );
}
