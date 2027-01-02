import { useRef, useState } from "react";
import { Camera, ImageUp, Trash2 } from "lucide-react";
import Sheet from "@/components/form/Sheet";
import { Avatar } from "@/components/page/DataTable";
import { squarePhoto } from "@/lib/photo";
import { errorMessage, farmApi } from "@/services/api";
import { toast } from "@/services/toast";

/**
 * Choose, take or remove a staff photo. `url` is where it is saved: /auth/photo for your own, /staff/:id/photo for the owner
 * changing someone else's. The picture is made square and small on this device before it is sent.
 */
export default function PhotoSheet({ name, photo, url, onClose, onSaved }: { name: string; photo: string | null; url: string; onClose: () => void; onSaved: (version: string | null) => void }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  // The sheet only opens after a tap, so the window is there to ask.
  const [phone] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const pick = useRef<HTMLInputElement>(null);
  const shoot = useRef<HTMLInputElement>(null);

  const chosen = async (file: File | undefined) => {
    if (!file) return;
    setProblem("");
    try {
      const data = await squarePhoto(file);
      setImage(data);
      setPreview(`data:image/jpeg;base64,${data}`);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "That photo can't be used");
    }
  };
  const send = async (remove: boolean) => {
    setBusy(true);
    setProblem("");
    try {
      const { data } = remove ? await farmApi.delete<{ photo: string | null }>(url) : await farmApi.put<{ photo: string | null }>(url, { image });
      toast.success(remove ? "Photo removed" : "Photo saved", name);
      onSaved(data.photo);
    } catch (err) {
      setProblem(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Sheet icon={Camera} title={`Photo · ${name}`} about="Square · Shown instead of initials" onClose={onClose}>
      <div className="f-form ph-sheet">
        <div className="ph-face"><Avatar name={name} size="xl" photo={preview ?? photo} /></div>
        <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => void chosen(e.target.files?.[0])} />
        <input ref={shoot} type="file" accept="image/*" capture="user" hidden onChange={(e) => void chosen(e.target.files?.[0])} />
        <div className="f-actions">
          <button type="button" className="f-btn" disabled={busy} onClick={() => pick.current?.click()}><ImageUp size={18} aria-hidden="true" /> Upload photo</button>
          {phone && <button type="button" className="f-btn" disabled={busy} onClick={() => shoot.current?.click()}><Camera size={18} aria-hidden="true" /> Take photo</button>}
        </div>
        {problem && <p className="f-alert" role="alert">{problem}</p>}
        <div className="f-actions">
          {image && <button type="button" className="f-btn f-btn-main" disabled={busy} onClick={() => void send(false)}>Save photo</button>}
          {photo && !image && <button type="button" className="f-btn" disabled={busy} onClick={() => void send(true)}><Trash2 size={18} aria-hidden="true" /> Remove photo</button>}
        </div>
      </div>
    </Sheet>
  );
}
