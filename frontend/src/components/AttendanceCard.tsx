import { useState } from "react";
import { fmtDay, pct } from "../lib/format";
import type { Calendar, Sector } from "../lib/types";
import { MemberHeatmap } from "./Heatmap";
import { Segmented, StatusChip } from "./ui";

/** A person's library card: ruled fields across the top, the year of stamps below. */
export function AttendanceCard({ cal, name, sector, range, onRange }: { cal: Calendar; name: string; sector: Sector; range: number; onRange: (d: number) => void }) {
  const s = cal.stats;
  const [showAll, setShowAll] = useState(false);
  const fields = [
    { label: "Attendance", value: pct(s.rate), sub: `${s.present + s.late} of ${s.expected} days` },
    { label: "Current streak", value: `${s.streak}`, sub: `best ${s.longest_streak}` },
    { label: "Usually in", value: s.avg_check_in ?? "–", sub: "average check-in" },
    { label: "Late", value: `${s.late}`, sub: s.late === 1 ? "day" : "days" },
    ...(sector === "office" ? [{ label: "Average day", value: s.avg_hours != null ? `${s.avg_hours.toFixed(1)}h` : "–", sub: "check-in to out" }] : [{ label: "Absent", value: `${s.absent}`, sub: s.absent === 1 ? "day" : "days" }]),
  ];
  const recent = [...cal.days].reverse().filter((d) => ["present", "late", "absent"].includes(d.status));

  return (
    <section className="overflow-hidden rounded-[6px] border border-rule bg-card shadow-[0_1px_2px_rgba(21,23,28,.04)]">
      <dl className="grid grid-cols-2 border-b-2 border-ink sm:grid-cols-3 lg:grid-cols-5">
        {fields.map((f) => (
          <div key={f.label} className="border-r border-b border-rule px-5 py-4 last:border-r-0 lg:border-b-0">
            <dt className="text-[12px] font-semibold text-ink-3">{f.label}</dt>
            <dd className="num mt-1 text-[1.65rem] font-bold leading-none">{f.value}</dd>
            <dd className="mt-1 text-[12px] text-ink-3">{f.sub}</dd>
          </div>
        ))}
      </dl>
      <div className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold">Every working day</h2>
          <Segmented label="Range" value={range} onChange={onRange} options={[{ value: 91, label: "3 months" }, { value: 182, label: "6 months" }, { value: 365, label: "Year" }]} />
        </div>
        <MemberHeatmap days={cal.days} name={name} />
      </div>
      <div className="border-t border-rule">
        <h2 className="px-5 pt-4 text-[15px] font-semibold">Recent days</h2>
        {recent.length === 0 ? <p className="px-5 py-4 text-sm text-ink-2">No working days recorded yet.</p> : (
          <ul className="ruled mx-5 mt-2 mb-4 [background-position:0_2rem]">
            {(showAll ? recent : recent.slice(0, 8)).map((d) => (
              <li key={d.date} className="grid h-8 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 text-sm">
                <span className="num text-ink-2">{fmtDay(d.date)}</span>
                <span className="num text-[13px]">{d.check_in ? `${d.check_in}${d.check_out ? ` – ${d.check_out}` : ""}` : ""}</span>
                <StatusChip status={d.status} />
              </li>
            ))}
          </ul>
        )}
        {recent.length > 8 && (
          <button onClick={() => setShowAll(!showAll)} className="mx-5 mb-4 text-sm font-semibold text-stamp hover:underline">{showAll ? "Show fewer" : `Show all ${recent.length}`}</button>
        )}
      </div>
    </section>
  );
}
