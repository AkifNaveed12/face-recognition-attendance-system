import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, MonitorSmartphone } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../../lib/api";
import { useSession } from "../../lib/auth";
import { fmtLong, fmtShort, lateCutoff, pct, terms, WEEKDAYS } from "../../lib/format";
import type { Overview as OverviewData, PersonRate } from "../../lib/types";
import { Button, Empty, ErrorNote, PageHeader, Panel, Segmented, Spinner, cx } from "../../components/ui";

const axis = { fontSize: 11, fontFamily: "var(--font-mono)", fill: "var(--color-ink-3)" };
const tooltipStyle = {
  contentStyle: { background: "var(--color-card)", border: "1px solid var(--color-rule-strong)", borderRadius: 6, fontSize: 13, boxShadow: "0 8px 24px -8px rgba(21,23,28,.25)" },
  labelStyle: { fontWeight: 600, color: "var(--color-ink)" },
  cursor: { fill: "var(--color-sunk)", opacity: 0.6 },
};

export default function Overview() {
  const { org } = useSession();
  const t = terms(org.sector);
  const [days, setDays] = useState(30);
  const { data, error, isLoading } = useQuery({
    queryKey: ["overview", days],
    queryFn: () => api<OverviewData>(`/analytics/overview?days=${days}`),
    refetchInterval: 60_000,
  });

  return (
    <>
      <PageHeader
        title="Overview"
        sub={data ? fmtLong(data.trend.at(-1)!.date) : " "}
        actions={
          <>
            <Segmented label="Period" value={days} onChange={setDays} options={[{ value: 7, label: "7 days" }, { value: 30, label: "30 days" }, { value: 90, label: "90 days" }]} />
            <Link to="/kiosk"><Button icon={<MonitorSmartphone className="size-4" />}>Open kiosk</Button></Link>
          </>
        }
      />
      <ErrorNote error={error} />
      {isLoading && <Spinner />}
      {data && (data.members === 0 ? <Onboarding enrolled={data.enrolled} /> : <Dashboard d={data} people={t.people.toLowerCase()} office={org.sector === "office"} cutoff={lateCutoff(org)} />)}
    </>
  );
}

function Onboarding({ enrolled }: { enrolled: number }) {
  const { org } = useSession();
  const t = terms(org.sector);
  const steps = [
    { done: true, title: "Workspace created", body: `${org.name} runs on ${org.sector === "office" ? "check-in and check-out" : "one morning check-in"}.`, to: "/app/settings", cta: "Review settings" },
    { done: false, title: `Add your ${t.people.toLowerCase()}`, body: `Add them one by one, or share the invite code so they can request to join.`, to: "/app/people", cta: `Add ${t.people.toLowerCase()}` },
    { done: enrolled > 0, title: "Enroll faces", body: "Take a photo of each person, or upload one. Rollcall stores a face as 128 numbers, not the photo.", to: "/app/people", cta: "Enroll faces" },
    { done: false, title: "Put a kiosk at the door", body: "Open the kiosk on a tablet or laptop at the entrance. People blink and they're in.", to: "/kiosk", cta: "Open kiosk" },
  ];
  return (
    <Panel title="Get set up" className="max-w-3xl">
      <ol className="divide-y divide-rule">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-wrap items-center gap-4 py-4 first:pt-0 last:pb-0">
            <span className={cx("num flex size-8 shrink-0 items-center justify-center rounded-[5px] border text-sm font-bold", s.done ? "border-stamp bg-stamp text-white" : "border-rule-strong text-ink-2")}>
              {s.done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{s.title}</p>
              <p className="text-sm text-ink-2">{s.body}</p>
            </div>
            {!s.done && <Link to={s.to}><Button size="sm">{s.cta}</Button></Link>}
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function Dashboard({ d, people, office, cutoff }: { d: OverviewData; people: string; office: boolean; cutoff: string }) {
  const today = d.today;
  const attended = today.present + today.late;
  const trend = d.trend.filter((x) => x.working).map((x) => ({ ...x, label: fmtShort(x.date), attended: x.present + x.late }));
  const seg = (n: number) => (today.expected ? `${(100 * n) / today.expected}%` : "0%");

  return (
    <div className="space-y-5">
      {/* Today: one sentence and one bar that answer "who's here?" */}
      <section className="rounded-[6px] border border-rule bg-card p-5 sm:p-6">
        {today.working ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <p className="text-[1.35rem] leading-snug sm:text-[1.6rem]">
                <span className="num text-[2.4rem] font-bold leading-none sm:text-[3rem]">{attended}</span>
                <span className="text-ink-2"> of </span>
                <span className="num font-semibold">{today.expected}</span>
                <span className="text-ink-2"> {people} are in today</span>
              </p>
              <Link to="/app/register" className="inline-flex items-center gap-1.5 text-sm font-semibold text-stamp hover:underline">
                See who's missing <ArrowRight className="size-4" />
              </Link>
            </div>
            <div className="mt-5 flex h-3 overflow-hidden rounded-[3px] bg-sunk" role="img" aria-label={`${today.present} on time, ${today.late} late, ${today.pending} not in yet, ${today.absent} absent`}>
              <span className="bg-stamp" style={{ width: seg(today.present) }} />
              <span className="bg-late" style={{ width: seg(today.late) }} />
              <span className="bg-[repeating-linear-gradient(135deg,var(--color-rule-strong)_0_2px,transparent_2px_6px)]" style={{ width: seg(today.absent) }} />
            </div>
            <dl className="mt-4 flex flex-wrap gap-x-7 gap-y-2 text-sm">
              <Legend swatch="bg-stamp" label="On time" value={today.present} />
              <Legend swatch="bg-late" label={`Late (after ${cutoff})`} value={today.late} />
              <Legend swatch="bg-sunk border border-rule-strong" label="Not in yet" value={today.pending} />
              <Legend swatch="bg-[repeating-linear-gradient(135deg,var(--color-rule-strong)_0_2px,transparent_2px_5px)] border border-rule-strong" label="Absent" value={today.absent} />
              {office && <Legend label="On site now" value={today.on_site} />}
              {office && <Legend label="Checked out" value={today.checked_out} />}
            </dl>
          </>
        ) : (
          <p className="text-lg text-ink-2">Today isn't a working day. <span className="num text-ink">{attended}</span> checked in anyway.</p>
        )}
        {d.enrolled < d.members && (
          <p className="mt-4 rounded-[5px] bg-late-tint px-3 py-2 text-sm text-late-ink">
            {d.members - d.enrolled} of {d.members} {people} have no face enrolled, so the kiosk can't recognise them. <Link to="/app/people?filter=unenrolled" className="font-semibold underline">Enroll them</Link>
          </p>
        )}
      </section>

      <div className="grid gap-5 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Attendance by day"
          action={<span className="text-[13px] text-ink-2">Period average <strong className="num text-ink">{pct(d.period.rate)}</strong></span>}
        >
          {trend.length < 2 ? <Empty title="Not enough days yet">The trend fills in after a couple of working days.</Empty> : (
            <div className="h-[260px]" role="img" aria-label={`Daily attendance for the last ${d.days} days, average ${pct(d.period.rate)}`}>
              <ResponsiveContainer>
                <ComposedChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                  <CartesianGrid vertical={false} stroke="var(--color-rule)" />
                  <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={{ stroke: "var(--color-rule-strong)" }} minTickGap={24} />
                  <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip {...tooltipStyle} formatter={(v, n) => [v, n === "present" ? "On time" : n === "late" ? "Late" : n === "expected" ? "Expected" : n]} />
                  <Bar dataKey="present" stackId="a" fill="var(--color-stamp)" maxBarSize={22} />
                  <Bar dataKey="late" stackId="a" fill="var(--color-late)" maxBarSize={22} radius={[2, 2, 0, 0]} />
                  <Line dataKey="expected" stroke="var(--color-ink)" strokeDasharray="4 3" strokeWidth={1.5} dot={false} type="stepAfter" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
          <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-ink-2">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-stamp" />On time</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-late" />Late</span>
            <span className="flex items-center gap-1.5"><span className="w-4 border-t-[1.5px] border-dashed border-ink" />Expected</span>
          </p>
        </Panel>
        <Attention lowest={d.lowest} late={d.most_late} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="When people arrive" action={<span className="num text-[13px] text-ink-2">avg {d.period.avg_check_in ?? "–"}</span>}>
          {d.arrivals.length === 0 ? <Empty title="No check-ins in this period" /> : (
            <div className="h-[220px]" role="img" aria-label={`Check-in times in 15 minute slots. Average arrival ${d.period.avg_check_in}.`}>
              <ResponsiveContainer>
                <BarChart data={d.arrivals} margin={{ top: 16, right: 8, bottom: 0, left: -18 }}>
                  <CartesianGrid vertical={false} stroke="var(--color-rule)" />
                  <XAxis dataKey="time" tick={axis} tickLine={false} axisLine={{ stroke: "var(--color-rule-strong)" }} />
                  <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip {...tooltipStyle} formatter={(v) => [v, "Check-ins"]} />
                  <ReferenceLine x={cutoffBucket(cutoff)} stroke="var(--color-late-ink)" strokeDasharray="3 3" label={{ value: `late after ${cutoff}`, position: "insideTopRight", fontSize: 11, fill: "var(--color-late-ink)" }} />
                  <Bar dataKey="count" fill="var(--color-ink-2)" radius={[2, 2, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
        <Panel title="Attendance by weekday" action={d.period.on_time != null && <span className="text-[13px] text-ink-2">On time <strong className="num text-ink">{pct(d.period.on_time)}</strong></span>}>
          {d.weekdays.length === 0 ? <Empty title="No working days in this period yet" /> : (
            <ul className="space-y-2.5">
              {d.weekdays.map((w) => (
                <li key={w.weekday} className="grid grid-cols-[3rem_1fr_3.5rem] items-center gap-3 text-sm">
                  <span className="num text-ink-2">{WEEKDAYS[w.weekday]}</span>
                  <span className="h-5 overflow-hidden rounded-[3px] bg-sunk"><span className="block h-full bg-stamp" style={{ width: `${w.rate}%` }} /></span>
                  <span className="num text-right font-semibold">{pct(w.rate)}</span>
                </li>
              ))}
            </ul>
          )}
          {office && d.period.avg_hours != null && <p className="mt-4 border-t border-rule pt-3 text-sm text-ink-2">Average day on site: <strong className="num text-ink">{d.period.avg_hours.toFixed(1)} h</strong></p>}
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title="Departments" action={<Link to="/app/heatmaps" className="text-sm font-semibold text-stamp hover:underline">Heatmaps</Link>} bodyClass="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-left text-[12px] font-semibold text-ink-3">
                <tr className="border-b border-rule"><th className="px-5 py-2.5 font-semibold">Name</th><th className="px-3 py-2.5 text-right font-semibold">In today</th><th className="px-3 py-2.5 font-semibold">Attendance, {d.days} days</th><th className="px-5 py-2.5 text-right font-semibold">Late</th></tr>
              </thead>
              <tbody>
                {d.departments.map((dep) => (
                  <tr key={dep.id ?? "none"} className="border-b border-rule last:border-0">
                    <td className="px-5 py-3 font-medium">{dep.name}<span className="num ml-2 text-[12px] text-ink-3">{dep.members}</span></td>
                    <td className="num px-3 py-3 text-right">{dep.present_today}/{dep.members}</td>
                    <td className="px-3 py-3">
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-28 overflow-hidden rounded-[2px] bg-sunk"><span className="block h-full bg-stamp" style={{ width: `${dep.rate ?? 0}%` }} /></span>
                        <span className="num">{pct(dep.rate)}</span>
                      </span>
                    </td>
                    <td className="num px-5 py-3 text-right">{dep.late}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title="Latest at the door">
          {d.recent.length === 0 ? <p className="text-sm text-ink-2">Nobody has checked in today yet.</p> : (
            <ul className="space-y-2.5">
              {d.recent.map((r, i) => (
                <li key={i} className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate font-medium">{r.name}</span>
                  <span className={cx("num shrink-0 rounded-[3px] border px-1.5 py-0.5 text-[12px] font-bold", r.check_out ? "border-ink-3 text-ink-2" : r.status === "late" ? "border-late-ink text-late-ink" : "border-stamp text-stamp")}>
                    {r.check_out ? `OUT ${r.check_out}` : `IN ${r.check_in}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function cutoffBucket(cutoff: string) {
  const [h, m] = cutoff.split(":").map(Number);
  const b = Math.floor((h * 60 + m) / 15) * 15;
  return `${String(Math.floor(b / 60)).padStart(2, "0")}:${String(b % 60).padStart(2, "0")}`;
}

function Legend({ swatch, label, value }: { swatch?: string; label: string; value: number }) {
  return (
    <div className="flex items-center gap-2">
      {swatch && <span className={cx("size-3 rounded-[2px]", swatch)} aria-hidden />}
      <dt className="text-ink-2">{label}</dt>
      <dd className="num font-semibold">{value}</dd>
    </div>
  );
}

function Attention({ lowest, late }: { lowest: PersonRate[]; late: PersonRate[] }) {
  const [tab, setTab] = useState<"absent" | "late">("absent");
  const rows = tab === "absent" ? lowest : late;
  return (
    <Panel title="Needs attention" action={<Segmented label="Show" value={tab} onChange={setTab} options={[{ value: "absent", label: "Absent" }, { value: "late", label: "Late" }]} />}>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-2">{tab === "absent" ? "Nobody missed a working day in this period." : "Nobody arrived late in this period."}</p>
      ) : (
        <ul className="divide-y divide-rule">
          {rows.map((p) => (
            <li key={p.user_id}>
              <Link to={`/app/people/${p.user_id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-stamp">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{p.name}</span>
                  <span className="block truncate text-[12px] text-ink-3">{p.department ?? "No department"}</span>
                </span>
                <span className="num shrink-0 text-sm">{tab === "absent" ? <>{p.absent} missed · {pct(p.rate)}</> : <>{p.late}× late</>}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
