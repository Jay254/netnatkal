import { useEffect, useState } from "react";
import type { z } from "zod";
import { errorField, errorMessage } from "@/services/api";

/** Scrolls something new in a long form to where the person is looking. Also works as a `ref`. */
export const reveal = (el: Element | null) => el?.scrollIntoView({ block: "center" });

/** Sends a form: checks it with the server's own rules first, then keeps track of "saving" and what went wrong. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; field?: string } | null>(null);

  // The field in question can be far above the Save button, and then Save seems to do nothing.
  useEffect(() => {
    if (problem) reveal((document.querySelector("dialog[open]") ?? document).querySelector(".f-error, .f-alert"));
  }, [problem]);

  async function submit<T extends z.ZodType>(schema: T, values: z.input<T>, send: (values: z.input<T>) => Promise<unknown>): Promise<boolean> {
    const checked = schema.safeParse(values);
    if (!checked.success) {
      const [issue] = checked.error.issues;
      setProblem({ message: issue.message, field: issue.path.join(".") || undefined });
      return false;
    }
    setProblem(null);
    setBusy(true);
    try {
      await send(values);
      return true;
    } catch (err) {
      setProblem({ message: errorMessage(err), field: errorField(err) });
      return false;
    } finally {
      setBusy(false);
    }
  }
  /** The message for one field, so it can be shown beside it. */
  const errorFor = (field: string) => (problem?.field === field ? problem.message : undefined);
  /** The message when it isn't about one of these fields. */
  const otherError = (...shown: string[]) => (problem && !(problem.field && shown.includes(problem.field)) ? problem.message : undefined);
  return { busy, submit, errorFor, otherError, clear: () => setProblem(null) };
}
