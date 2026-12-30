import { AlertTriangle, ArrowUpRight, PackageX, ShieldCheck, Syringe } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import { Task } from "@/components/page/Page";
import { Link } from "@/lib/router";
import { dosesNow, dueText, type DueDose, type HealthNow } from "./health-types";

const Open = ({ to, children }: { to: string; children: string }) => <Link to={to} className="f-btn">{children} <ArrowUpRight size={16} aria-hidden="true" /></Link>;

/** Reminders for the "Needs attention" card. They come back every day until the dose is recorded. */
export function healthTasks(h: HealthNow | null, role: string) {
  if (!h) return [];
  const name = (d: DueDose) => `${h.products.find((p) => p.id === d.productId)!.name} for ${h.batches.find((b) => b.id === d.batchId)!.name}: ${dueText(d, h.today).toLowerCase()}`;
  const list = (doses: DueDose[]) => `${doses.slice(0, 3).map(name).join(". ")}${doses.length > 3 ? `. And ${doses.length - 3} more` : ""}.`;
  const now = dosesNow(h);
  const late = now.filter((d) => d.state === "overdue");
  const soon = now.filter((d) => d.state !== "overdue");
  const drafts = h.products.filter((p) => p.active && !p.approved);
  const unknown = h.holds.filter((x) => !x.until);
  return [
    late.length > 0 && <Task key="late" icon={AlertTriangle} tone="red" title="Vaccine or medicine late" count={late.length} text={list(late)}><Open to="/farm/health">Open health</Open></Task>,
    soon.length > 0 && <Task key="soon" icon={Syringe} tone="gold" title={soon.some((d) => d.state === "today") ? "Vaccine or medicine due" : "Vaccine or medicine due soon"} count={soon.length} text={list(soon)}><Open to="/farm/health">Open health</Open></Task>,
    role === "owner" && unknown.length > 0 && <Task key="unknown" icon={AlertTriangle} tone="red" title="Withdrawal days not known" count={unknown.length} text={`Eggs are held until you enter them: ${unknown.map((x) => x.product).join(", ")}.`}><Open to="/farm/health">Open health</Open></Task>,
    role !== "worker" && h.held > 0 && <Task key="held" icon={PackageX} tone="gold" title="Eggs held back" text={`${formatEggs(h.held)} can't be sold because of a medicine.`}><Open to="/farm/eggs">Open eggs</Open></Task>,
    role === "owner" && drafts.length > 0 && <Task key="drafts" icon={ShieldCheck} tone="navy" title="Medicines to check with the vet" count={drafts.length} text={`${drafts.slice(0, 4).map((p) => p.name).join(", ")}${drafts.length > 4 ? " and more" : ""}. Drafts remind nobody.`}><Open to="/farm/health">Open health</Open></Task>,
  ].filter(Boolean);
}
