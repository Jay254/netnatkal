import { useId, useState } from "react";
import Image from "next/image";
import { AlertCircle, Camera, ImageOff } from "lucide-react";
import AppLoader from "@/components/shared/AppLoader";
import { errorMessage, farmApi } from "@/services/api";
import { photoUrl } from "./health-types";

/** A real photo from the farm, or a plain sign that there is none. Never a stand-in picture. */
export function Photo({ id, alt, large }: { id: string | null; alt: string; large?: boolean }) {
  if (!id) return <span className={`fh-photo none${large ? " large" : ""}`}><ImageOff size={large ? 34 : 22} aria-hidden="true" /><span className={large ? "" : "sr-only"}>No photo yet</span></span>;
  // Already small, and only for people who are signed in: nothing for the image server to do.
  return <Image draggable={false} className={`fh-photo${large ? " large" : ""}`} src={photoUrl(id)} alt={alt} width={large ? 640 : 88} height={large ? 480 : 88} unoptimized />;
}

const LIMIT = 700_000;
/** Phone photos are several megabytes. This makes a JPEG that still shows the small print. */
async function shrink(file: File): Promise<Blob> {
  const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
  for (const [side, quality] of [[1600, 0.82], [1280, 0.75], [1000, 0.6]]) {
    const scale = Math.min(1, side / Math.max(picture.width, picture.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    const draw = canvas.getContext("2d")!;
    draw.fillStyle = "#fff";
    draw.fillRect(0, 0, canvas.width, canvas.height);
    draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (blob && blob.size <= LIMIT) return blob;
  }
  throw new Error("too large");
}

export function PhotoField({ label, hint, value, onChange, error }: { label: string; hint?: string; value: string | null; onChange: (id: string | null) => void; error?: string }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const take = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setProblem("");
    try {
      const small = await shrink(file).catch(() => null);
      if (!small) return setProblem("This phone can't read that picture. Try another photo.");
      onChange((await farmApi.post<{ id: string }>("/health/photos", small, { headers: { "Content-Type": "image/jpeg" }, timeout: 60_000 })).data.id);
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const wrong = problem || error;
  return (
    <div className="f-field">
      <p className="f-label">{label}</p>
      {value && <Photo id={value} alt={label} large />}
      <div className="fh-take">
        <input id={id} type="file" accept="image/*" disabled={busy} onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
        <label className="f-btn" htmlFor={id}>{busy ? <><AppLoader size={18} color="currentColor" /> Sending the photo…</> : <><Camera size={19} aria-hidden="true" /> {value ? "Take another photo" : "Take or choose a photo"}</>}</label>
      </div>
      {wrong ? <p className="f-error" role="alert"><AlertCircle size={16} aria-hidden="true" /> {wrong}</p> : hint && <p className="f-hint">{hint}</p>}
    </div>
  );
}
