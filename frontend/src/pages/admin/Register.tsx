import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, PencilLine, Search, Trash2 } from "lucide-react";
import { api, download } from "../../lib/api";
import { useSession } from "../../lib/auth";
import { fmtLong, isoDay, parseDay, terms } from "../../lib/format";
import type { Department, RegisterRow } from "../../lib/types";
import { Button, Dialog, Empty, ErrorNote, Field, Input, PageHeader, Panel, Segmented, Select, Spinner, StatusChip } from "../../components/ui";

type Filter = "all" | "missing" | "late" | "in";

export default function Register() {
  const { org } = useSession();
  const t = terms(org.sector);
  const qc = useQueryClient();
  const [day, setDay] = useState<string | null>(null);
  const [dept, setDept] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<RegisterRow | null>(null);

  const reg = useQuery({
    queryKey: ["register", day, dept],
    queryFn: () => api<{ date: string; is_working_day: boolean; rows: RegisterRow[] }>(`/attendance/day?${new URLSearchParams({ ...(day && { day }), ...(dept && { department_id: dept }) })}`),
    refetchInterval: 30_000,
  });
  const depts = useQuery({ queryKey: ["departments"], queryFn: () => api<Department[]>("/org/departments") });
  const remove = useMutation({
    mutationFn: (id: number) => api(`/attendance/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["register"] }),
  });

  const current = reg.data?.date;
  const today = isoDay(new Date());
  const shift = (n: number) => {
    const d = parseDay(current ?? today);
    d.setDate(d.getDate() + n);
    setDay(isoDay(d));
  };

  const rows = useMemo(() => {
    const all = reg.data?.rows ?? [];
    const needle = q.trim().toLowerCase();
    return all.filter((r) =>
      (filter === "all" || (filter === "missing" && (r.status === "absent" || r.status === "pending")) || (filter === "late" && r.status === "late") || (filter === "in" && (r.status === "present" || r.status === "late")))
      && (!needle || r.name.toLowerCase().includes(needle) || r.member_code?.toLowerCase().includes(needle)));
  }, [reg.data, filter, q]);

  const counts = useMemo(() => {
    const all = reg.data?.rows ?? [];
    return {
      in: all.filter((r) => r.status === "present" || r.status === "late").length,
      missing: all.filter((r) => r.status === "absent" || r.status === "pending").length,
      late: all.filter((r) => r.status === "late").length,
    };
  }, [reg.data]);

  return (
    <>
      <PageHeader
        title="Register"
        sub={current ? `${fmtLong(current)}${reg.data && !reg.data.is_working_day ? " · not a working day" : ""}` : " "}
        actions={
          <>
            <div className="flex items-center rounded-[5px] border border-rule-strong bg-card">
              <button onClick={() => shift(-1)} className="flex size-10 items-center justify-center text-ink-2 hover:text-ink" aria-label="Previous day"><ChevronLeft className="size-4" /></button>
              <input type="date" max={today} value={current ?? ""} onChange={(e) => e.target.value && setDay(e.target.value)} className="num h-10 border-x border-rule bg-transparent px-2 text-sm" aria-label="Date" />
              <button onClick={() => shift(1)} disabled={!current || current >= today} className="flex size-10 items-center justify-center text-ink-2 hover:text-ink disabled:opacity-30" aria-label="Next day"><ChevronRight className="size-4" /></button>
            </div>
            {current && (
              <Button icon={<Download className="size-4" />} onClick={() => download(`/attendance/export?start=${current}&end=${current}${dept ? `&department_id=${dept}` : ""}`, `register_${current}.csv`)}>CSV</Button>
            )}
          </>
        }
      />
      <Panel bodyClass="p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-rule p-4">
          <Segmented<Filter> label="Filter" value={filter} onChange={setFilter} options={[
            { value: "all", label: `All ${reg.data?.rows.length ?? ""}` },
            { value: "missing", label: `Missing ${counts.missing}` },
            { value: "late", label: `Late ${counts.late}` },
            { value: "in", label: `In ${counts.in}` },
          ]} />
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
            <Input aria-label="Search by name or ID" placeholder="Search name or ID" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
          </div>
          <Select aria-label={t.group} value={dept} onChange={(e) => setDept(e.target.value)} className="w-auto min-w-[170px]">
            <option value="">All {t.groups.toLowerCase()}</option>
            {depts.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        </div>
        <ErrorNote error={reg.error} />
        {reg.isLoading ? <Spinner /> : rows.length === 0 ? (
          <div className="p-5"><Empty title={reg.data?.rows.length ? "Nobody matches this filter" : `No ${t.people.toLowerCase()} yet`} action={!reg.data?.rows.length && <Link to="/app/people"><Button>Add {t.people.toLowerCase()}</Button></Link>} /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-rule text-left text-[12px] text-ink-3">
                  <th className="px-5 py-2.5 font-semibold">Name</th>
                  <th className="px-3 py-2.5 font-semibold">{t.group}</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-3 py-2.5 font-semibold">In</th>
                  {org.sector === "office" && <th className="px-3 py-2.5 font-semibold">Out</th>}
                  <th className="px-3 py-2.5 font-semibold">How</th>
                  <th className="px-5 py-2.5"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.user_id} className="border-b border-rule last:border-0 hover:bg-paper/60">
                    <td className="px-5 py-2.5">
                      <Link to={`/app/people/${r.user_id}`} className="font-medium hover:text-stamp hover:underline">{r.name}</Link>
                      {r.member_code && <span className="num ml-2 text-[12px] text-ink-3">{r.member_code}</span>}
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">{r.department ?? "–"}</td>
                    <td className="px-3 py-2.5"><StatusChip status={r.status} /></td>
                    <td className="num px-3 py-2.5">{r.check_in ?? "–"}</td>
                    {org.sector === "office" && <td className="num px-3 py-2.5">{r.check_out ?? "–"}</td>}
                    <td className="px-3 py-2.5 text-[13px] text-ink-2">
                      {r.source === "kiosk" ? <span title={r.score ? `Match score ${r.score}` : undefined}>Face{r.score ? <span className="num text-ink-3"> · {r.score.toFixed(2)}</span> : null}</span> : r.source === "manual" ? <span title={r.note ?? undefined}>Manual{r.note ? " · note" : ""}</span> : !r.enrolled ? <span className="text-late-ink">No face enrolled</span> : "–"}
                    </td>
                    <td className="px-5 py-2.5">
                      <div className="flex justify-end gap-1">
                        {r.status !== "none" && <Button size="sm" variant="ghost" icon={<PencilLine className="size-3.5" />} onClick={() => setEditing(r)}>{r.record_id ? "Edit" : "Mark"}</Button>}
                        {r.record_id && (
                          <Button size="sm" variant="ghost" aria-label={`Remove ${r.name}'s record`} icon={<Trash2 className="size-3.5" />} onClick={() => confirm(`Remove ${r.name}'s attendance for this day?`) && remove.mutate(r.record_id!)} />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {editing && current && <MarkDialog row={editing} day={current} office={org.sector === "office"} defaultIn={org.start_time} onClose={() => setEditing(null)} />}
    </>
  );
}

function MarkDialog({ row, day, office, defaultIn, onClose }: { row: RegisterRow; day: string; office: boolean; defaultIn: string; onClose: () => void }) {
  const qc = useQueryClient();
  const [checkIn, setIn] = useState(row.check_in ?? defaultIn);
  const [checkOut, setOut] = useState(row.check_out ?? "");
  const [note, setNote] = useState(row.note ?? "");
  const save = useMutation({
    mutationFn: () => api("/attendance/manual", { method: "PUT", body: { user_id: row.user_id, day, check_in: checkIn, check_out: checkOut || null, note: note || null } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["register"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  return (
    <Dialog open onClose={onClose} title={`${row.record_id ? "Edit" : "Mark"} ${row.name}`}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-ink-2">{fmtLong(day)}. Manual marks are labelled as manual in reports.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Check-in">{(id) => <Input id={id} type="time" required value={checkIn} onChange={(e) => setIn(e.target.value)} className="num" />}</Field>
          {office && <Field label="Check-out">{(id) => <Input id={id} type="time" value={checkOut} onChange={(e) => setOut(e.target.value)} className="num" />}</Field>}
        </div>
        <Field label="Note (optional)" hint="For example: forgot to scan, approved late arrival.">{(id, d) => <Input id={id} aria-describedby={d} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <ErrorNote error={save.error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={save.isPending}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}
