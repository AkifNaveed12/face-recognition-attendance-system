import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownUp, Download } from "lucide-react";
import { api, download } from "../../lib/api";
import { useSession } from "../../lib/auth";
import { isoDay, pct, terms } from "../../lib/format";
import type { Department, Stats } from "../../lib/types";
import { Button, Empty, ErrorNote, Field, Input, PageHeader, Panel, Select, Spinner } from "../../components/ui";

type Row = Stats & { user_id: number; name: string; member_code: string | null; department: string | null };
type Key = "name" | "rate" | "late" | "absent" | "avg_check_in" | "avg_hours";

function preset(days: number) {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - days + 1);
  return { start: isoDay(start), end: isoDay(end) };
}

export default function Reports() {
  const { org } = useSession();
  const t = terms(org.sector);
  const [range, setRange] = useState(preset(30));
  const [dept, setDept] = useState("");
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: "rate", dir: 1 });
  const qs = new URLSearchParams({ ...range, ...(dept && { department_id: dept }) }).toString();
  const report = useQuery({ queryKey: ["summary", qs], queryFn: () => api<{ rows: Row[] }>(`/attendance/summary?${qs}`), placeholderData: (p) => p });
  const depts = useQuery({ queryKey: ["departments"], queryFn: () => api<Department[]>("/org/departments") });
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => [...(report.data?.rows ?? [])].sort((a, b) => {
    const x = a[sort.key] ?? -1, y = b[sort.key] ?? -1;
    return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
  }), [report.data, sort]);
  const totals = rows.reduce((s, r) => ({ expected: s.expected + r.expected, attended: s.attended + r.present + r.late, late: s.late + r.late }), { expected: 0, attended: 0, late: 0 });

  const header = (key: Key, label: string, right = false) => (
    <th className={`px-3 py-2.5 font-semibold first:pl-5 ${right ? "text-right" : ""}`} aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button onClick={() => setSort({ key, dir: sort.key === key ? (-sort.dir as 1 | -1) : 1 })} className="inline-flex items-center gap-1 hover:text-ink">
        {label}<ArrowDownUp className="size-3" aria-hidden />
      </button>
    </th>
  );

  return (
    <>
      <PageHeader
        title="Reports"
        sub="Attendance per person for any range up to a year. The CSV has one row per person per working day, absences included."
        actions={<Button variant="primary" icon={<Download className="size-4" />} loading={busy} onClick={async () => { setBusy(true); try { await download(`/attendance/export?${qs}`, `attendance_${range.start}_${range.end}.csv`); } finally { setBusy(false); } }}>Export CSV</Button>}
      />
      <Panel bodyClass="p-0">
        <div className="flex flex-wrap items-end gap-3 border-b border-rule p-4">
          <Field label="From">{(id) => <Input id={id} type="date" value={range.start} max={range.end} onChange={(e) => setRange({ ...range, start: e.target.value })} className="num w-auto" />}</Field>
          <Field label="To">{(id) => <Input id={id} type="date" value={range.end} min={range.start} max={isoDay(new Date())} onChange={(e) => setRange({ ...range, end: e.target.value })} className="num w-auto" />}</Field>
          <div className="flex gap-1.5">
            {[7, 30, 90, 365].map((d) => <Button key={d} size="sm" variant="ghost" onClick={() => setRange(preset(d))}>{d === 365 ? "Year" : `${d}d`}</Button>)}
          </div>
          <Field label={t.group} className="ml-auto">{(id) => (
            <Select id={id} value={dept} onChange={(e) => setDept(e.target.value)} className="w-auto min-w-[170px]">
              <option value="">All</option>
              {depts.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          )}</Field>
        </div>
        <ErrorNote error={report.error} />
        {report.isLoading ? <Spinner /> : rows.length === 0 ? <div className="p-5"><Empty title={`No ${t.people.toLowerCase()} in this report`} /></div> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-rule text-left text-[12px] text-ink-3">
                  {header("name", "Name")}
                  <th className="px-3 py-2.5 font-semibold">{t.group}</th>
                  {header("rate", "Attendance", true)}
                  <th className="px-3 py-2.5 text-right font-semibold">Days</th>
                  {header("late", "Late", true)}
                  {header("absent", "Absent", true)}
                  {header("avg_check_in", "Usually in", true)}
                  {org.sector === "office" && header("avg_hours", "Avg day", true)}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.user_id} className="border-b border-rule hover:bg-paper/60">
                    <td className="px-5 py-2.5"><Link to={`/app/people/${r.user_id}`} className="font-medium hover:text-stamp hover:underline">{r.name}</Link>{r.member_code && <span className="num ml-2 text-[12px] text-ink-3">{r.member_code}</span>}</td>
                    <td className="px-3 py-2.5 text-ink-2">{r.department ?? "–"}</td>
                    <td className={`num px-3 py-2.5 text-right font-semibold ${r.rate != null && r.rate < 75 ? "text-alert" : ""}`}>{pct(r.rate)}</td>
                    <td className="num px-3 py-2.5 text-right text-ink-2">{r.present + r.late}/{r.expected}</td>
                    <td className="num px-3 py-2.5 text-right">{r.late}</td>
                    <td className="num px-3 py-2.5 text-right">{r.absent}</td>
                    <td className="num px-3 py-2.5 text-right">{r.avg_check_in ?? "–"}</td>
                    {org.sector === "office" && <td className="num px-3 py-2.5 text-right">{r.avg_hours != null ? `${r.avg_hours.toFixed(1)}h` : "–"}</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="text-sm font-semibold">
                  <td className="px-5 py-3" colSpan={2}>{rows.length} {rows.length === 1 ? t.person : t.people.toLowerCase()}</td>
                  <td className="num px-3 py-3 text-right">{pct(totals.expected ? (100 * totals.attended) / totals.expected : null)}</td>
                  <td className="num px-3 py-3 text-right">{totals.attended}/{totals.expected}</td>
                  <td className="num px-3 py-3 text-right">{totals.late}</td>
                  <td className="num px-3 py-3 text-right">{totals.expected - totals.attended}</td>
                  <td colSpan={org.sector === "office" ? 2 : 1} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
