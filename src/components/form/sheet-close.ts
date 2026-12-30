import { createContext } from "react";

/** Closes the sheet a form is in, so the form's Submit can put Cancel next to itself. Null outside a sheet. */
export const SheetClose = createContext<(() => void) | null>(null);

/** `auto`: it already has sensible answers, so it only counts as done once the others are. */
export type Step = { id: string; label: string; done: boolean; auto: boolean };
/** What the sheet's name and steps are, where its buttons go, and how a Section tells the sheet about itself. */
export const SheetSteps = createContext<{ title: string; percent: number | null; footer: HTMLElement | null; report: (id: string, step: Omit<Step, "id"> | null) => void } | null>(null);
