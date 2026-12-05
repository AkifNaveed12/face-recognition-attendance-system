import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { onWaking } from "../lib/api";

/** The API sleeps after 15 idle minutes on the free plan; say so instead of looking broken. */
export function WakeBanner() {
  const [waking, setWaking] = useState(false);
  useEffect(() => onWaking(setWaking), []);
  if (!waking) return null;
  return (
    <div role="status" className="rise fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-[6px] bg-ink px-4 py-2.5 text-sm text-paper shadow-[0_10px_30px_-8px_rgba(21,23,28,.5)]">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      Waking the server. This takes up to a minute after a quiet spell.
    </div>
  );
}
