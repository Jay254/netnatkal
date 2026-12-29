import type { ReactNode } from "react";
import { CloudOff, type LucideIcon } from "lucide-react";
import PageLoader from "@/components/shared/PageLoader";

/** What a page shows instead of its content: nothing yet, or it couldn't load. */
export function Blank({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="f-blank">
      <Icon size={36} aria-hidden="true" />
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export const LoadFailed = ({ message, onRetry }: { message: string; onRetry: () => void }) => (
  <Blank icon={CloudOff} title="Couldn't load this" action={<button type="button" className="f-btn" onClick={onRetry}>Try again</button>}>{message}</Blank>
);

/** Loading, failed or loaded. When a reload fails, what was there stays with a note above it. */
export function Loaded<T>({ state, children }: { state: { data: T | null; error: string; reload: () => void }; children: (data: T) => ReactNode }) {
  if (!state.data) return state.error ? <LoadFailed message={state.error} onRetry={state.reload} /> : <PageLoader />;
  return (
    <>
      {state.error && <p className="f-stale"><CloudOff size={18} aria-hidden="true" /> Showing what was loaded before. {state.error}</p>}
      {children(state.data)}
    </>
  );
}
