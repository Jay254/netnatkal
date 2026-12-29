import { FlaskConical, PencilLine } from "lucide-react";

/** The number is a guess or an old figure; nobody has counted the birds to confirm it. */
export const NotConfirmed = () => <span className="f-tag f-tag-amber"><PencilLine size={14} aria-hidden="true" /> Not confirmed</span>;
export const Demo = () => <span className="f-tag f-tag-plain"><FlaskConical size={14} aria-hidden="true" /> Demo</span>;
