import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import { Loader2, LogOut } from "lucide-react";
import { api, ApiError, tokens } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Stamp, stampDate, stampTime } from "../components/Stamp";
import { Button, Logo, cx } from "../components/ui";

type Result =
  | { result: "checked_in"; name: string; department: string | null; time: string; status: "present" | "late" }
  | { result: "checked_out"; name: string; time: string; hours: number }
  | { result: "already"; name: string; time?: string; check_out?: string | null }
  | { result: "unknown" }
  | { result: "no_face"; message: string };

type Phase = "setup" | "loading" | "ready" | "checking" | "result" | "error";
type Hint = "none" | "far" | "many" | "blink";

const MP_VERSION = "1.3.0";
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
const MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const RESULT_MS = 3800;
const CLOSED = 0.5; // blendshape score: eyes shut
const OPEN = 0.25;

export default function Kiosk() {
  const { user, signOut } = useAuth();
  const nav = useNavigate();
  const [kioskToken, setKioskToken] = useState(tokens.kiosk());
  const [phase, setPhase] = useState<Phase>(kioskToken ? "loading" : "setup");
  const [hint, setHint] = useState<Hint>("none");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [org, setOrg] = useState<{ org_name: string; sector: string; enrolled: number } | null>(null);
  const [clock, setClock] = useState(new Date());
  const [starting, setStarting] = useState(false);

  const video = useRef<HTMLVideoElement>(null);
  const landmarker = useRef<FaceLandmarker | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const blink = useRef<{ open: boolean; closedAt: number }>({ open: false, closedAt: 0 });

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  async function startKiosk() {
    setStarting(true);
    try {
      const { token } = await api<{ token: string }>("/kiosk/session", { method: "POST" });
      tokens.setKiosk(token);
      signOut(); // the door device must never hold an admin session
      setKioskToken(token);
      setPhase("loading");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start the kiosk");
    } finally {
      setStarting(false);
    }
  }

  function exitKiosk() {
    if (!confirm("Exit kiosk mode on this device? An admin will need to start it again.")) return;
    tokens.setKiosk(null);
    nav("/", { replace: true });
  }

  const fail = useCallback((msg: string, revoked = false) => {
    if (revoked) {
      tokens.setKiosk(null);
      setKioskToken(null);
    }
    setError(msg);
    setPhase(revoked ? "setup" : "error");
  }, []);

  // org info + keep the free-tier API warm while the kiosk is open
  useEffect(() => {
    if (!kioskToken) return;
    const ping = () => api<{ org_name: string; sector: string; enrolled: number }>("/kiosk/me", { token: kioskToken })
      .then(setOrg)
      .catch((e) => e instanceof ApiError && e.status === 401 && fail("This kiosk was signed out by an admin.", true));
    ping();
    const t = setInterval(ping, 8 * 60_000);
    return () => clearInterval(t);
  }, [kioskToken, fail]);

  // camera + liveness model
  useEffect(() => {
    if (!kioskToken) return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (cancelled) return;
        video.current!.srcObject = stream;
        await video.current!.play();
      } catch {
        return fail("Camera unavailable. Allow camera access for this site, then reload.");
      }
      try {
        const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
        const files = await FilesetResolver.forVisionTasks(WASM);
        const lm = await FaceLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: MODEL, delegate: "GPU" },
          runningMode: "VIDEO",
          numFaces: 2,
          outputFaceBlendshapes: true,
        });
        if (cancelled) return lm.close();
        landmarker.current = lm;
        setPhase("ready");
      } catch {
        fail("The liveness check couldn't load. Check the internet connection, then reload.");
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      landmarker.current?.close();
      landmarker.current = null;
    };
  }, [kioskToken, fail]);

  const identify = useCallback(async () => {
    const v = video.current;
    if (!v || !kioskToken) return;
    setPhase("checking");
    const scale = Math.min(1, 720 / v.videoWidth);
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.88));
    const form = new FormData();
    form.append("frame", blob!, "frame.jpg");
    try {
      setResult(await api<Result>("/kiosk/identify", { form, token: kioskToken }));
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return fail("This kiosk was signed out by an admin.", true);
      setResult({ result: "no_face", message: e instanceof Error ? e.message : "Something went wrong" });
    }
    setPhase("result");
    setTimeout(() => {
      blink.current = { open: false, closedAt: 0 };
      setResult(null);
      setPhase((p) => (p === "result" ? "ready" : p));
    }, RESULT_MS);
  }, [kioskToken, fail]);

  // detection loop: guidance + open -> closed -> open blink
  useEffect(() => {
    if (phase !== "ready") return;
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const v = video.current, lm = landmarker.current;
      if (!v || !lm || now - last < 66 || v.readyState < 2 || phaseRef.current !== "ready") return;
      last = now;
      const res = lm.detectForVideo(v, now);
      const faces = res.faceLandmarks;
      if (!faces.length) {
        blink.current.open = false;
        return setHint("none");
      }
      if (faces.length > 1) return setHint("many");
      const xs = faces[0].map((p) => p.x);
      if (Math.max(...xs) - Math.min(...xs) < 0.2) return setHint("far");
      setHint("blink");
      const shapes = res.faceBlendshapes[0]?.categories ?? [];
      const score = (n: string) => shapes.find((s) => s.categoryName === n)?.score ?? 0;
      const eyes = Math.min(score("eyeBlinkLeft"), score("eyeBlinkRight"));
      const b = blink.current;
      if (eyes < OPEN && !b.closedAt) b.open = true;
      else if (eyes > CLOSED && b.open && !b.closedAt) b.closedAt = now;
      else if (eyes < OPEN && b.closedAt) {
        const quick = now - b.closedAt < 1500;
        blink.current = { open: true, closedAt: 0 };
        if (quick) identify();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, identify]);

  if (phase === "setup") {
    return (
      <div className="flex min-h-dvh flex-col bg-cloth px-6 py-6 text-cloth-ink">
        <Logo light />
        <div className="mx-auto flex max-w-lg flex-1 flex-col justify-center gap-5">
          <h1 className="display text-[2.8rem]">Kiosk</h1>
          {error && <p role="alert" className="rounded-[5px] bg-white/10 px-3 py-2 text-sm">{error}</p>}
          {user && user.role !== "member" && user.status === "active" ? (
            <>
              <p className="text-cloth-muted">Turn this device into the check-in point for <strong className="text-cloth-ink">people at the door</strong>. You'll be signed out here, so nobody at the kiosk can reach admin pages.</p>
              <Button variant="primary" size="lg" onClick={startKiosk} loading={starting} className="self-start">Start kiosk on this device</Button>
            </>
          ) : (
            <>
              <p className="text-cloth-muted">An admin needs to sign in on this device and start the kiosk.</p>
              <Link to="/signin" className="self-start"><Button size="lg">Admin sign in</Button></Link>
            </>
          )}
        </div>
      </div>
    );
  }

  const prompt = phase === "loading" ? "Getting the camera ready" : phase === "checking" ? "Checking" : phase === "error" ? error
    : hint === "many" ? "One person at a time" : hint === "far" ? "Come a little closer" : hint === "blink" ? "Now blink" : "Look at the camera";
  const ring = phase === "checking" ? "border-white" : hint === "blink" ? "border-[#82bd98]" : hint === "far" || hint === "many" ? "border-late" : "border-white/45";

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-cloth text-cloth-ink">
      <header className="flex items-center justify-between px-6 py-4 sm:px-10">
        <div className="flex items-center gap-4">
          <Logo light />
          {org && <span className="hidden border-l border-white/20 pl-4 text-lg font-semibold sm:inline">{org.org_name}</span>}
        </div>
        <div className="text-right">
          <p className="num text-3xl font-bold leading-none sm:text-4xl">{stampTime(clock)}</p>
          <p className="num mt-1 text-[13px] tracking-[0.15em] text-cloth-muted">{stampDate(clock)}</p>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 pb-6">
        <div className="relative w-full max-w-[880px] overflow-hidden rounded-[10px] bg-black shadow-[0_30px_80px_-30px_rgba(0,0,0,.8)]">
          <video ref={video} playsInline muted className="aspect-video w-full -scale-x-100 object-cover" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
            <div className={cx("aspect-[3/4] h-[74%] rounded-[50%] border-[3px] transition-colors duration-200", ring, hint === "blink" && phase === "ready" && "border-solid", hint !== "blink" && "border-dashed")} />
          </div>
          {(phase === "result" || phase === "checking") && (
            <div className="absolute inset-0 flex items-center justify-center bg-card/[.92]">
              {phase === "checking" ? <Loader2 className="size-14 animate-spin text-ink-2" aria-label="Checking" /> : result && <ResultView r={result} sector={org?.sector ?? "office"} />}
            </div>
          )}
        </div>
        <p role="status" aria-live="assertive" className={cx("min-h-[3rem] text-center text-[clamp(1.6rem,4vw,2.6rem)] font-bold tracking-[-0.02em]", phase === "error" && "max-w-xl text-xl font-semibold text-late")}>
          {phase === "result" ? "" : prompt}
        </p>
        {phase === "ready" && org?.enrolled === 0 && <p className="text-sm text-late">No faces are enrolled in this workspace yet.</p>}
      </main>

      <footer className="flex items-center justify-between gap-4 px-6 py-3 text-[13px] text-cloth-muted sm:px-10">
        <span>Blink to prove it's really you. Photos don't work.</span>
        <button onClick={exitKiosk} className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-2 py-1 hover:bg-white/10 hover:text-cloth-ink"><LogOut className="size-3.5" />Exit kiosk</button>
      </footer>
    </div>
  );
}

function ResultView({ r, sector }: { r: Result; sector: string }) {
  const date = stampDate();
  switch (r.result) {
    case "checked_in":
      return (
        <div className="flex flex-col items-center gap-6 px-6 text-center text-ink">
          <Stamp word={r.status === "late" ? "In · Late" : "In"} time={r.time} date={date} tone={r.status === "late" ? "amber" : "green"} size="xl" animate />
          <p className="text-[clamp(1.5rem,3.6vw,2.4rem)] font-bold">{greeting()}, {first(r.name)}</p>
        </div>
      );
    case "checked_out":
      return (
        <div className="flex flex-col items-center gap-6 px-6 text-center text-ink">
          <Stamp word="Out" time={r.time} date={date} tone="ink" size="xl" animate />
          <p className="text-[clamp(1.5rem,3.6vw,2.4rem)] font-bold">See you, {first(r.name)}</p>
          <p className="num text-lg text-ink-2">{r.hours.toFixed(1)} hours today</p>
        </div>
      );
    case "already":
      return (
        <div className="flex flex-col items-center gap-4 px-6 text-center text-ink">
          <p className="text-[clamp(1.5rem,3.6vw,2.4rem)] font-bold">You're already in, {first(r.name)}</p>
          <p className="num text-lg text-ink-2">
            {r.check_out ? `Checked out at ${r.check_out}` : r.time ? `Checked in at ${r.time}` : ""}
            {sector === "office" && !r.check_out ? ". Check out after 30 minutes." : ""}
          </p>
        </div>
      );
    case "unknown":
      return (
        <div className="flex max-w-lg flex-col items-center gap-3 px-6 text-center text-ink">
          <p className="text-[clamp(1.5rem,3.6vw,2.4rem)] font-bold">We couldn't match your face</p>
          <p className="text-lg text-ink-2">Face the camera straight on and try again. If it keeps happening, ask an admin to re-enroll you.</p>
        </div>
      );
    default:
      return <p className="max-w-lg px-6 text-center text-2xl font-bold text-ink">{r.message}</p>;
  }
}

const first = (n: string) => n.split(" ")[0];
function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
