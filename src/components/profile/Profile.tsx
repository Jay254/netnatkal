import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { initials } from "@/lib/text";

/* A person's own page, the same for staff and customers: who they are on top, then cards of facts. Navy and gold, like the sign-in page. */

const FOCUS = "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-navy";
/** Buttons on the page and in its forms are navy here. */
export const PROFILE = "mx-auto grid w-full max-w-4xl gap-5 text-navy [&_.f-btn-main:hover]:bg-navy/90 [&_.f-btn-main]:border-navy [&_.f-btn-main]:bg-navy [&_.fm-head-icon]:bg-navy";

/** An egg in a gold ring, with the person's initials: the farm's answer to a photo. */
const Egg = ({ name }: { name: string }) => (
  <span aria-hidden="true" className="grid h-[132px] w-[108px] place-items-center rounded-[50%_50%_50%_50%/60%_60%_40%_40%] border-4 border-brand-yolk bg-navy pt-3 font-display text-[34px] font-bold tracking-[-.02em] text-white ring-4 ring-white">{initials(name)}</span>
);

export function ProfileTop({ name, role, line, as: Name = "h2", children }: { name: string; role: string; line: string; as?: "h1" | "h2"; children: ReactNode }) {
  return (
    <section aria-label="Who you are" className="overflow-hidden rounded-3xl bg-white shadow-sm">
      <div aria-hidden="true" className="h-24 bg-navy sm:h-28" />
      <div className="-mt-[76px] grid justify-items-center gap-2.5 px-5 pb-6 text-center sm:-mt-20 sm:pb-8">
        <Egg name={name} />
        <Name className="mt-1.5 max-w-full break-words font-display text-[27px] font-bold leading-tight tracking-[-.02em] sm:text-[31px]">{name}</Name>
        <p className="rounded-full bg-brand-yolk/25 px-3.5 py-1 text-[14.5px] font-bold">{role}</p>
        <p className="text-[15.5px] text-gray-600">{line}</p>
        <div className="mt-2.5 flex w-full max-w-[420px] flex-col gap-2.5 sm:w-auto sm:max-w-none sm:flex-row">{children}</div>
      </div>
    </section>
  );
}

const LOOKS = { main: "bg-navy text-white hover:bg-navy/90", quiet: "border border-gray-300 bg-white hover:bg-gray-50" };
export function ProfileButton({ icon: Icon, look = "main", onClick, children }: { icon: LucideIcon; look?: keyof typeof LOOKS; onClick: () => void; children: ReactNode }) {
  return <button type="button" onClick={onClick} className={`inline-flex min-h-14 items-center justify-center gap-2.5 rounded-xl px-6 text-[16px] font-bold transition active:scale-[.98] sm:min-h-12 sm:text-[15px] ${LOOKS[look]} ${FOCUS}`}><Icon size={19} aria-hidden="true" /> {children}</button>;
}

export function ProfileCard({ title, children, foot }: { title: string; children: ReactNode; foot?: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col rounded-3xl bg-white p-5 shadow-sm sm:p-6">
      <h2 className="font-display text-[20px] font-bold tracking-[-.015em]">{title}</h2>
      <dl className="mt-2 grow">{children}</dl>
      {foot && <div className="mt-2 border-t border-gray-200 pt-3 text-[14.5px] leading-snug text-gray-600">{foot}</div>}
    </section>
  );
}

/** One fact. `note` is what it is good for, or what is missing without it. */
export function Fact({ icon: Icon, label, note, children }: { icon: LucideIcon; label: string; note?: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[44px_minmax(0,1fr)] items-start gap-x-3.5 border-b border-gray-200 py-4 last:border-0">
      <span aria-hidden="true" className="row-span-3 grid size-11 place-items-center rounded-xl bg-sky"><Icon size={20} /></span>
      <dt className="text-[14px] leading-snug text-gray-600">{label}</dt>
      <dd className="col-start-2 break-words text-[16.5px] font-bold leading-snug">{children}</dd>
      {note && <dd className="col-start-2 mt-1 text-[14px] leading-snug text-gray-600">{note}</dd>}
    </div>
  );
}

export const PROFILE_LINK = `inline-flex min-h-11 items-center gap-1.5 rounded font-bold text-navy underline-offset-2 hover:underline ${FOCUS}`;
