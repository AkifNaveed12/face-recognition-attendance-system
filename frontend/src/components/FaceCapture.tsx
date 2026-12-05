import { useEffect, useRef, useState } from "react";
import { Camera, ImageUp, RotateCcw } from "lucide-react";
import { Button } from "./ui";

/** Take a photo with the webcam or pick a file; hands back a JPEG/PNG blob. */
export function FaceCapture({ onPhoto, busy }: { onPhoto: (photo: Blob) => void; busy?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const [live, setLive] = useState(false);
  const [error, setError] = useState("");

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setLive(false);
  };
  useEffect(() => stop, []);

  async function start() {
    setError("");
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      setLive(true);
      requestAnimationFrame(() => {
        if (video.current) video.current.srcObject = stream.current;
      });
    } catch {
      setError("Camera unavailable. Allow camera access in the browser, or upload a photo instead.");
    }
  }

  function snap() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => b && onPhoto(b), "image/jpeg", 0.92);
  }

  return (
    <div className="space-y-3">
      {live ? (
        <div className="relative overflow-hidden rounded-[6px] bg-ink">
          <video ref={video} autoPlay playsInline muted className="aspect-video w-full -scale-x-100 object-cover" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
            <div className="h-[72%] aspect-[3/4] rounded-[50%] border-2 border-dashed border-white/70" />
          </div>
        </div>
      ) : (
        <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-[6px] border border-dashed border-rule-strong bg-paper px-6 text-center text-sm text-ink-2">
          <p>Face the camera straight on, in even light, without sunglasses or a mask.</p>
        </div>
      )}
      {error && <p role="alert" className="text-sm font-medium text-alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {live ? (
          <>
            <Button variant="primary" icon={<Camera className="size-4" />} onClick={snap} loading={busy}>Take photo</Button>
            <Button variant="ghost" icon={<RotateCcw className="size-4" />} onClick={stop}>Stop camera</Button>
          </>
        ) : (
          <>
            <Button variant="primary" icon={<Camera className="size-4" />} onClick={start} disabled={busy}>Use camera</Button>
            <Button icon={<ImageUp className="size-4" />} onClick={() => file.current?.click()} loading={busy}>Upload photo</Button>
          </>
        )}
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onPhoto(f); e.target.value = ""; }} />
      </div>
    </div>
  );
}
