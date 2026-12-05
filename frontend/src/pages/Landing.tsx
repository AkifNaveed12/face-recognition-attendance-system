import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Building2, Eye, Lock, ScanFace, School } from "lucide-react";
import { API_URL } from "../lib/api";
import { useAuth, homeFor } from "../lib/auth";
import { isoDay } from "../lib/format";
import type { CalendarDay, HeatCell } from "../lib/types";
import { MemberHeatmap, RateHeatmap } from "../components/Heatmap";
import { Stamp, stampDate, stampTime } from "../components/Stamp";
import { Button, Logo, StatusChip, cx } from "../components/ui";

/* Deterministic sample data for the demo card: labelled "Sample" wherever it shows. */
function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}
function sampleDays(n: number): CalendarDay[] {
  const r = rng(7);
  const out: CalendarDay[] = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const wd = (d.getDay() + 6) % 7;
    const x = r();
    const status = wd > 4 ? "off" : i === 0 ? "pending" : x < 0.07 ? "absent" : x < 0.18 ? "late" : "present";
    const mins = status === "late" ? 9 * 60 + 12 + Math.floor(r() * 30) : 8 * 60 + 35 + Math.floor(r() * 30);
    const t = `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
    out.push({ date: isoDay(d), status, check_in: status === "present" || status === "late" ? t : null, check_out: status === "present" || status === "late" ? "17:3" + Math.floor(r() * 9) : null });
  }
  return out;
}
function sampleRates(n: number, base: number, seed: number): HeatCell[] {
  const r = rng(seed);
  const today = new Date();
  return Array.from({ length: n }, (_, k) => {
    const i = n - 1 - k;
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const working = (d.getDay() + 6) % 7 < 5;
    const rate = working ? Math.max(0, Math.min(100, base + (r() - 0.5) * 40)) : null;
    return { date: isoDay(d), rate, attended: rate == null ? 0 : Math.round((rate / 100) * 24), expected: working ? 24 : 0, pending: false };
  });
}

export default function Landing() {
  const { user } = useAuth();
  const [stamps, setStamps] = useState(0);
  const [now, setNow] = useState(new Date());
  const days = useMemo(() => sampleDays(182), []);
  const deptA = useMemo(() => sampleRates(91, 90, 3), []);
  const deptB = useMemo(() => sampleRates(91, 72, 11), []);

  useEffect(() => {
    fetch(`${API_URL}/health`).catch(() => {}); // wake the free-tier API before anyone signs in
  }, []);

  const press = () => {
    setNow(new Date());
    setStamps((s) => s + 1);
  };
  const out = stamps > 0 && stamps % 2 === 0;

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-[1240px] items-center justify-between px-5 py-5 sm:px-8">
        <Link to="/" aria-label="Rollcall home"><Logo /></Link>
        <nav aria-label="Site" className="flex items-center gap-1 sm:gap-2">
          <a href="#how" className="hidden rounded px-3 py-2 text-sm font-medium text-ink-2 hover:text-ink md:block">How it works</a>
          <a href="#sectors" className="hidden rounded px-3 py-2 text-sm font-medium text-ink-2 hover:text-ink md:block">Office &amp; school</a>
          {user ? (
            <Link to={homeFor(user)}><Button variant="primary" size="sm">Open Rollcall</Button></Link>
          ) : (
            <>
              <Link to="/signin" className="rounded px-3 py-2 text-sm font-semibold hover:bg-sunk">Sign in</Link>
              <Link to="/signup"><Button variant="primary" size="sm">Create workspace</Button></Link>
            </>
          )}
        </nav>
      </header>

      {/* First viewport: the mechanism, working */}
      <section className="mx-auto grid max-w-[1240px] items-center gap-10 px-5 pt-6 pb-16 sm:px-8 lg:grid-cols-[1.15fr_1fr] lg:gap-14 lg:pt-10 lg:pb-24">
        <div className="order-2 lg:order-1">
          <div className="relative overflow-hidden rounded-[10px] bg-cloth p-4 text-cloth-ink shadow-[0_40px_80px_-40px_rgba(22,58,43,.9)] sm:p-6">
            <div className="flex items-center justify-between pb-4">
              <span className="text-sm font-semibold">Main entrance</span>
              <span className="num text-xl font-bold">{stampTime(now)}</span>
            </div>
            <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[6px] bg-[#0d2219] sm:aspect-[16/10]">
              <svg viewBox="0 0 240 200" className="h-[82%] text-cloth-muted" aria-hidden>
                <path d="M120 38c-24 0-40 19-40 46 0 30 17 52 40 52s40-22 40-52c0-27-16-46-40-46Z" fill="currentColor" opacity=".16" />
                <path d="M52 200c4-36 32-56 68-56s64 20 68 56" fill="currentColor" opacity=".16" />
                <ellipse cx="120" cy="92" rx="66" ry="80" fill="none" stroke="currentColor" strokeOpacity=".7" strokeWidth="2" strokeDasharray="6 6" />
              </svg>
              {stamps > 0 && (
                <div className="absolute inset-0 flex items-center justify-center bg-card/90">
                  <Stamp stampKey={stamps} word={out ? "Out" : "In"} time={stampTime(now)} date={stampDate(now)} tone={out ? "ink" : "green"} size="xl" animate />
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
              <p className="text-lg font-bold">{stamps === 0 ? "Now blink" : out ? "See you tomorrow" : "Good to see you"}</p>
              <button onClick={press} className="inline-flex h-11 items-center gap-2 rounded-[6px] bg-card px-4 text-sm font-semibold text-ink transition-transform hover:bg-white active:translate-y-px">
                <Eye className="size-4" aria-hidden />{stamps === 0 ? "Try the stamp" : out ? "Stamp in again" : "Stamp out"}
              </button>
            </div>
          </div>
          <p className="mt-3 text-[13px] text-ink-3">Demo of the kiosk screen. No camera is used on this page.</p>
        </div>

        <div className="order-1 lg:order-2">
          <h1 className="display text-[clamp(3.1rem,7.4vw,5.6rem)]">Walk up. Blink. You're in.</h1>
          <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-ink-2">
            Rollcall takes attendance by face at a shared kiosk by the door. A blink proves it's a live person, not a photo.
            Offices get check-in and check-out; schools get one morning roll call.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={user ? homeFor(user) : "/signup"}><Button variant="primary" size="lg">{user ? "Open Rollcall" : "Create a workspace"}<ArrowRight className="size-4" /></Button></Link>
            {!user && <Link to="/join"><Button size="lg">I have an invite code</Button></Link>}
          </div>
          <p className="mt-5 text-sm text-ink-3">Free to set up. Runs in the browser on any laptop or tablet with a camera.</p>
        </div>
      </section>

      {/* The card */}
      <section className="border-y border-rule bg-card">
        <div className="mx-auto grid max-w-[1240px] gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:py-24">
          <div>
            <h2 className="display text-[clamp(2.2rem,4.5vw,3.4rem)]">Every person gets a card</h2>
            <p className="mt-5 max-w-md text-[17px] leading-relaxed text-ink-2">
              Each check-in is a stamp. Over a term or a year the card fills up, and the gaps show at a glance.
              People see their own card; admins see everyone's.
            </p>
            <ul className="mt-6 space-y-2 text-[15px] text-ink-2">
              <li className="flex items-center gap-2.5"><span className="size-3 rounded-[2px] bg-h4" />Green: on time</li>
              <li className="flex items-center gap-2.5"><span className="size-3 rounded-[2px] bg-late" />Amber: late</li>
              <li className="flex items-center gap-2.5"><span className="size-3 rounded-[2px] border border-ink-3 bg-card" />Empty box: absent</li>
            </ul>
          </div>
          <div className="min-w-0 -rotate-[0.6deg] rounded-[6px] border border-rule-strong bg-paper p-5 shadow-[0_24px_50px_-28px_rgba(21,23,28,.45)] sm:p-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-ink pb-3">
              <span className="text-xl font-bold">Sample person</span>
              <span className="text-[13px] text-ink-3">Engineering · Sample data</span>
            </div>
            <dl className="grid grid-cols-3 border-b border-rule">
              {[["Attendance", "93%"], ["Streak", "14"], ["Usually in", "08:49"]].map(([k, v]) => (
                <div key={k} className="border-r border-rule py-3 pr-3 last:border-0 [&:not(:first-child)]:pl-4">
                  <dt className="text-[12px] font-semibold text-ink-3">{k}</dt>
                  <dd className="num mt-1 text-2xl font-bold">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-5">
              <MemberHeatmap days={days} name="Sample person" />
            </div>
          </div>
        </div>
      </section>

      {/* Sectors */}
      <section id="sectors" className="mx-auto max-w-[1240px] scroll-mt-6 px-5 py-16 sm:px-8 lg:py-24">
        <h2 className="display max-w-2xl text-[clamp(2.2rem,4.5vw,3.4rem)]">Built for the door you have</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {[
            { icon: Building2, title: "Office", body: "People check in when they arrive and check out when they leave.", rules: [["Check-in", "On arrival, late after your start time plus grace"], ["Check-out", "Same kiosk, any time after 30 minutes"], ["Reports", "Hours on site, late arrivals, absences by department"]], stamps: [["In", "08:52", "green"], ["Out", "17:41", "ink"]] },
            { icon: School, title: "School", body: "One check-in each morning. Present, late or absent, by class.", rules: [["Check-in", "Once each morning, late after the bell plus grace"], ["Absent", "Anyone not in by the end of the day"], ["Reports", "Attendance rate per student and per class"]], stamps: [["In", "07:58", "green"], ["Late", "08:14", "amber"]] },
          ].map(({ icon: Icon, title, body, rules, stamps: s }) => (
            <article key={title} className="flex flex-col rounded-[6px] border border-rule-strong bg-card">
              <div className="flex flex-col-reverse items-start justify-between gap-4 border-b-2 border-ink p-6 sm:flex-row">
                <div>
                  <h3 className="flex items-center gap-2 text-2xl font-bold"><Icon className="size-5" aria-hidden />{title}</h3>
                  <p className="mt-2 text-ink-2">{body}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {s.map(([w, t, tone]) => <Stamp key={w} word={w} time={t} tone={tone as "green" | "ink" | "amber"} size="sm" />)}
                </div>
              </div>
              <dl className="flex-1 divide-y divide-rule px-6">
                {rules.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[6.5rem_1fr] gap-4 py-3.5 text-[15px]">
                    <dt className="font-semibold">{k}</dt>
                    <dd className="text-ink-2">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="p-6 pt-2"><Link to={`/signup?sector=${title.toLowerCase()}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-stamp hover:underline">Start {title === "Office" ? "an office" : "a school"} workspace <ArrowRight className="size-4" /></Link></div>
            </article>
          ))}
        </div>
      </section>

      {/* Setup sequence */}
      <section id="how" className="scroll-mt-6 bg-cloth text-cloth-ink">
        <div className="mx-auto max-w-[1240px] px-5 py-16 sm:px-8 lg:py-24">
          <h2 className="display max-w-2xl text-[clamp(2.2rem,4.5vw,3.4rem)]">Running by tomorrow morning</h2>
          <ol className="mt-10 grid gap-px overflow-hidden rounded-[6px] bg-white/15 md:grid-cols-3">
            {[
              ["Create the workspace", "Pick Office or School, set the start time, grace period and working days."],
              ["Add people and enroll faces", "Add them yourself or share an invite code. Enroll each face with one photo."],
              ["Open the kiosk at the door", "Any laptop or tablet with a camera. People walk up, blink and they're stamped."],
            ].map(([t, b], i) => (
              <li key={t} className="bg-cloth p-6 sm:p-8">
                <span className="num text-sm font-bold text-[#82bd98]">Step {i + 1}</span>
                <h3 className="mt-3 text-xl font-bold">{t}</h3>
                <p className="mt-2 text-cloth-muted">{b}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* What admins get */}
      <section className="mx-auto max-w-[1240px] px-5 py-16 sm:px-8 lg:py-24">
        <h2 className="display max-w-3xl text-[clamp(2.2rem,4.5vw,3.4rem)]">Answers, not spreadsheets</h2>
        <p className="mt-4 max-w-xl text-[17px] text-ink-2">The dashboard is built around the questions admins actually ask. Everything below is sample data.</p>
        <div className="mt-10 grid items-start gap-5 lg:grid-cols-3">
          <Question q="Who's missing right now?">
            <ul className="divide-y divide-rule text-sm">
              {[["Sample person A", "present", "08:41"], ["Sample person B", "late", "09:23"], ["Sample person C", "pending", ""], ["Sample person D", "present", "08:57"]].map(([n, s, t]) => (
                <li key={n} className="flex items-center justify-between gap-3 py-2">
                  <span className="truncate">{n}</span>
                  <span className="flex items-center gap-2"><span className="num text-[13px] text-ink-2">{t}</span><StatusChip status={s as "present"} /></span>
                </li>
              ))}
            </ul>
          </Question>
          <Question q="Which department is slipping?">
            <p className="mb-2 text-[13px] font-semibold">Support</p>
            <RateHeatmap cells={deptA.slice(-49)} name="Sample department" />
            <p className="mt-3 mb-2 text-[13px] font-semibold">Warehouse</p>
            <RateHeatmap cells={deptB.slice(-49)} name="Sample department" />
          </Question>
          <Question q="Who keeps arriving late?">
            <ul className="space-y-2.5 text-sm">
              {[["Sample person E", 9], ["Sample person F", 6], ["Sample person G", 4]].map(([n, c]) => (
                <li key={n} className="grid grid-cols-[1fr_auto] items-center gap-3">
                  <span>{n}</span>
                  <span className="num font-semibold text-late-ink">{c}× late</span>
                  <span className="col-span-2 h-1.5 rounded-[2px] bg-sunk"><span className="block h-full rounded-[2px] bg-late" style={{ width: `${(Number(c) / 9) * 100}%` }} /></span>
                </li>
              ))}
            </ul>
          </Question>
        </div>
      </section>

      {/* Trust */}
      <section className="border-t border-rule bg-card">
        <div className="mx-auto grid max-w-[1240px] gap-8 px-5 py-14 sm:px-8 md:grid-cols-3">
          {[
            { icon: ScanFace, t: "No photo library", b: "A face is stored as 128 numbers, not a picture. Enrollment photos are discarded after the numbers are made." },
            { icon: Eye, t: "Photos don't pass", b: "The kiosk waits for a real blink before it checks a face, so holding up a picture isn't enough." },
            { icon: Lock, t: "Your workspace only", b: "Each organization's people and records are kept apart. The kiosk device can't open admin pages." },
          ].map(({ icon: Icon, t, b }) => (
            <div key={t}>
              <Icon className="size-6 text-stamp" aria-hidden />
              <h3 className="mt-3 text-lg font-bold">{t}</h3>
              <p className="mt-1.5 text-ink-2">{b}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto flex max-w-[1240px] flex-col items-start gap-8 px-5 py-20 sm:px-8 md:flex-row md:items-center md:justify-between">
        <h2 className="display max-w-2xl text-[clamp(2.4rem,5vw,4rem)]">Put a kiosk at the door tomorrow.</h2>
        <div className="flex flex-wrap gap-3">
          <Link to={user ? homeFor(user) : "/signup"}><Button variant="primary" size="lg">{user ? "Open Rollcall" : "Create a workspace"}</Button></Link>
          {!user && <Link to="/signin"><Button size="lg">Sign in</Button></Link>}
        </div>
      </section>

      <footer className="border-t border-rule">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm text-ink-3 sm:px-8">
          <Logo />
          <span className={cx("num")}>{new Date().getFullYear()} · Rollcall</span>
        </div>
      </footer>
    </div>
  );
}

function Question({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <article className="rounded-[6px] border border-rule bg-card p-5">
      <h3 className="mb-4 text-lg font-bold">{q}</h3>
      {children}
    </article>
  );
}
