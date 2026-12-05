import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, ScanFace, Search, UserPlus } from "lucide-react";
import { api } from "../../lib/api";
import { useSession } from "../../lib/auth";
import { pct, relative, terms } from "../../lib/format";
import type { Department, User } from "../../lib/types";
import { Avatar, Button, Dialog, Empty, ErrorNote, Field, Input, PageHeader, Panel, Segmented, Select, Spinner, StatusChip, cx } from "../../components/ui";

type Filter = "all" | "pending" | "unenrolled" | "admins" | "disabled";
const PAGE = 25;

export default function People() {
  const { org } = useSession();
  const t = terms(org.sector);
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const filter = (params.get("filter") as Filter) || "all";
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);

  const people = useQuery({ queryKey: ["members"], queryFn: () => api<User[]>("/members") });
  const depts = useQuery({ queryKey: ["departments"], queryFn: () => api<Department[]>("/org/departments") });
  const approve = useMutation({
    mutationFn: (id: number) => api(`/members/${id}/approve`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["members"] }),
  });

  const all = useMemo(() => people.data ?? [], [people.data]);
  const pending = all.filter((p) => p.status === "pending");
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all.filter((p) =>
      (filter === "all" ? p.status !== "pending" : filter === "pending" ? p.status === "pending" : filter === "unenrolled" ? !p.enrolled && p.status === "active" : filter === "admins" ? p.role !== "member" : p.status === "disabled")
      && (!dept || String(p.department_id) === dept)
      && (!needle || [p.name, p.email, p.member_code ?? ""].some((s) => s.toLowerCase().includes(needle))));
  }, [all, filter, dept, q]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const shown = list.slice(page * PAGE, page * PAGE + PAGE);
  const setFilter = (f: Filter) => {
    setPage(0);
    setParams(f === "all" ? {} : { filter: f });
  };

  return (
    <>
      <PageHeader
        title={t.people}
        sub={`${all.filter((p) => p.status === "active" && p.role === "member").length} active · ${all.filter((p) => p.enrolled).length} with a face enrolled`}
        actions={<Button variant="primary" icon={<UserPlus className="size-4" />} onClick={() => setAdding(true)}>Add {t.person}</Button>}
      />

      {pending.length > 0 && filter !== "pending" && (
        <Panel className="mb-5" title={`${pending.length} waiting for approval`} action={<Button size="sm" variant="ghost" onClick={() => setFilter("pending")}>Review all</Button>}>
          <ul className="divide-y divide-rule">
            {pending.slice(0, 3).map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <span className="text-sm"><strong className="font-semibold">{p.name}</strong> <span className="text-ink-2">{p.email}{p.department ? ` · ${p.department}` : ""}</span></span>
                <Button size="sm" icon={<Check className="size-3.5" />} loading={approve.isPending && approve.variables === p.id} onClick={() => approve.mutate(p.id)}>Approve</Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel bodyClass="p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-rule p-4">
          <Segmented<Filter> label="Filter" value={filter} onChange={setFilter} options={[
            { value: "all", label: "All" },
            { value: "pending", label: `Pending ${pending.length || ""}`.trim() },
            { value: "unenrolled", label: "No face" },
            { value: "admins", label: "Admins" },
            { value: "disabled", label: "Disabled" },
          ]} />
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
            <Input aria-label="Search people" placeholder="Search name, email or ID" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="pl-9" />
          </div>
          <Select aria-label={t.group} value={dept} onChange={(e) => { setDept(e.target.value); setPage(0); }} className="w-auto min-w-[170px]">
            <option value="">All {t.groups.toLowerCase()}</option>
            {depts.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        </div>
        <ErrorNote error={people.error} />
        {people.isLoading ? <Spinner /> : shown.length === 0 ? (
          <div className="p-5">
            <Empty title={all.length <= 1 ? `No ${t.people.toLowerCase()} yet` : "Nobody matches"} action={all.length <= 1 && <Button variant="primary" onClick={() => setAdding(true)}>Add {t.person}</Button>}>
              {all.length <= 1 && "Add people here, or share the invite link from Settings so they can request to join."}
            </Empty>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-rule text-left text-[12px] text-ink-3">
                  <th className="px-5 py-2.5 font-semibold">Name</th>
                  <th className="px-3 py-2.5 font-semibold">{t.group}</th>
                  <th className="px-3 py-2.5 font-semibold">Face</th>
                  <th className="px-3 py-2.5 font-semibold">Today</th>
                  <th className="px-3 py-2.5 text-right font-semibold">30 days</th>
                  <th className="px-5 py-2.5 font-semibold">Last sign-in</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id} className="border-b border-rule last:border-0 hover:bg-paper/60">
                    <td className="px-5 py-2.5">
                      <Link to={`/app/people/${p.id}`} className="group flex items-center gap-3">
                        <Avatar name={p.name} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium group-hover:text-stamp group-hover:underline">
                            {p.name}
                            {p.role !== "member" && <span className="ml-2 rounded-[3px] bg-ink px-1.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-paper">{p.role}</span>}
                            {p.status !== "active" && <span className={cx("ml-2 rounded-[3px] border px-1.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide", p.status === "pending" ? "border-late-ink text-late-ink" : "border-ink-3 text-ink-3")}>{p.status}</span>}
                          </span>
                          <span className="block truncate text-[12px] text-ink-3">{p.email}{p.member_code ? <span className="num"> · {p.member_code}</span> : null}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">{p.department ?? "–"}</td>
                    <td className="px-3 py-2.5">{p.enrolled ? <span className="inline-flex items-center gap-1 text-[13px] text-stamp-deep"><ScanFace className="size-4" />Enrolled</span> : <span className="text-[13px] text-late-ink">Not enrolled</span>}</td>
                    <td className="px-3 py-2.5">{p.today ? <StatusChip status={p.today} /> : <span className="text-ink-3">–</span>}</td>
                    <td className="num px-3 py-2.5 text-right">{p.rate_30d !== undefined ? pct(p.rate_30d) : "–"}</td>
                    <td className="px-5 py-2.5 text-[13px] text-ink-2">
                      {p.status === "pending" ? <Button size="sm" loading={approve.isPending && approve.variables === p.id} onClick={() => approve.mutate(p.id)}>Approve</Button> : relative(p.last_login_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-rule px-5 py-3 text-sm text-ink-2">
            <span className="num">{page * PAGE + 1}–{Math.min(list.length, (page + 1) * PAGE)} of {list.length}</span>
            <div className="flex gap-2">
              <Button size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
              <Button size="sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        )}
      </Panel>
      <InviteLink />
      {adding && <AddPerson depts={depts.data ?? []} onClose={() => setAdding(false)} />}
    </>
  );
}

function InviteLink() {
  const { org } = useSession();
  const [copied, setCopied] = useState(false);
  if (!org.join_code) return null;
  const link = `${location.origin}/join?code=${org.join_code}`;
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-dashed border-rule-strong px-5 py-4">
      <p className="text-sm text-ink-2">People can request to join with code <strong className="num tracking-[0.12em] text-ink">{org.join_code}</strong>. You approve each request.</p>
      <Button size="sm" icon={copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} onClick={() => navigator.clipboard.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}>
        {copied ? "Copied" : "Copy invite link"}
      </Button>
    </div>
  );
}

function AddPerson({ depts, onClose }: { depts: Department[]; onClose: () => void }) {
  const { org } = useSession();
  const t = terms(org.sector);
  const qc = useQueryClient();
  const nav = useNavigate();
  const [f, setF] = useState({ name: "", email: "", member_code: "", department_id: "", role: "member", password: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const create = useMutation({
    mutationFn: () => api<User>("/members", { body: { ...f, member_code: f.member_code || null, department_id: f.department_id ? Number(f.department_id) : null } }),
    onSuccess: (u) => {
      qc.invalidateQueries({ queryKey: ["members"] });
      nav(`/app/people/${u.id}?enroll=1`);
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };
  return (
    <Dialog open onClose={onClose} title={`Add ${t.person}`} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">{(id) => <Input id={id} required minLength={2} value={f.name} onChange={set("name")} autoFocus />}</Field>
          <Field label="Email" hint="They sign in with this.">{(id, d) => <Input id={id} aria-describedby={d} type="email" required value={f.email} onChange={set("email")} />}</Field>
          <Field label={`${t.code} (optional)`}>{(id) => <Input id={id} value={f.member_code} onChange={set("member_code")} className="num" />}</Field>
          <Field label={t.group}>{(id) => (
            <Select id={id} value={f.department_id} onChange={set("department_id")}>
              <option value="">None</option>
              {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          )}</Field>
          <Field label="Role" hint="Admins manage the workspace and aren't counted in attendance.">{(id, d) => (
            <Select id={id} aria-describedby={d} value={f.role} onChange={set("role")}>
              <option value="member">{t.person[0].toUpperCase() + t.person.slice(1)}</option>
              <option value="admin">Admin</option>
            </Select>
          )}</Field>
          <Field label="Temporary password" hint="At least 8 characters. Share it with them privately.">{(id, d) => <Input id={id} aria-describedby={d} type="text" required minLength={8} value={f.password} onChange={set("password")} className="num" autoComplete="off" />}</Field>
        </div>
        <ErrorNote error={create.error} />
        <div className="flex justify-end gap-2 border-t border-rule pt-4">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={create.isPending}>Add and enroll face</Button>
        </div>
      </form>
    </Dialog>
  );
}
