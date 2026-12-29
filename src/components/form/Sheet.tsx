import { useEffect, useId, useRef, type ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";

/** A panel over the page: rises from the bottom on phones, centred on bigger screens. The browser handles focus and Escape. */
export default function Sheet({ title, onClose, onBack, children }: { title: string; onClose: () => void; onBack?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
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
  return (
    <dialog
      ref={ref} className="f-sheet" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}
      // Only a press that starts on the dark area itself; a form is never lost by a slip while typing.
      onPointerDown={(e) => { if (e.target === e.currentTarget && !e.currentTarget.querySelector("form")) onClose(); }}
    >
      <header>
        {onBack && <button type="button" className="f-close" onClick={onBack} aria-label="Back"><ArrowLeft aria-hidden="true" /></button>}
        <h2 id={id}>{title}</h2>
        <button type="button" className="f-close" onClick={onClose} aria-label="Close"><X aria-hidden="true" /></button>
      </header>
      <div className="f-sheet-body">{children}</div>
    </dialog>
  );
}
