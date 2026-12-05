import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { api } from "../../lib/api";
import { useSession } from "../../lib/auth";
import { lateCutoff, terms, WEEKDAYS } from "../../lib/format";
import type { Department, Org } from "../../lib/types";
import { Button, ErrorNote, Field, Input, PageHeader, Panel, Select, cx } from "../../components/ui";

const ZONES: string[] = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? ["UTC"];

export default function Settings() {
  const { org } = useSession();
  const [params, setParams] = useSearchParams();
  return (
    <>
      <PageHeader title="Settings" sub="Rules here apply to everyone in the workspace." />
      {params.get("welcome") && (
        <div className="rise mb-5 flex items-start justify-between gap-4 rounded-[6px] border border-stamp/40 bg-stamp-tint px-5 py-4 text-sm text-stamp-deep">
          <p><strong>{org.name} is ready.</strong> Check the working hours below, add your {terms(org.sector).groups.toLowerCase()}, then add people from the {terms(org.sector).people} page.</p>
          <button onClick={() => setParams({})} aria-label="Dismiss" className="shrink-0 rounded p-0.5 hover:bg-white/50"><X className="size-4" /></button>
        </div>
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        <WorkspaceForm />
        <div className="space-y-5">
          <Departments />
          <Access />
        </div>
      </div>
    </>
  );
}

function WorkspaceForm() {
  const { org, refresh } = useSession();
  const t = terms(org.sector);
  const [f, setF] = useState({ ...org });
  const [saved, setSaved] = useState(false);
  const upd = (patch: Partial<Org>) => { setSaved(false); setF({ ...f, ...patch }); };
  const save = useMutation({
    mutationFn: () => api<Org>("/org", {
      method: "PATCH",
      body: { name: f.name, sector: f.sector, timezone: f.timezone, start_time: f.start_time, end_time: f.end_time, late_after_minutes: Number(f.late_after_minutes), working_days: f.working_days, match_threshold: f.match_threshold },
    }),
    onSuccess: async () => {
      await refresh();
      setSaved(true);
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  const strict = f.match_threshold ?? 0.4;

  return (
    <form onSubmit={submit}>
      <Panel title="Workspace and schedule">
        <div className="space-y-5">
          <Field label="Name">{(id) => <Input id={id} required minLength={2} value={f.name} onChange={(e) => upd({ name: e.target.value })} />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type" hint={f.sector === "office" ? "Check-in and check-out, hours on site." : "One morning check-in."}>{(id, d) => (
              <Select id={id} aria-describedby={d} value={f.sector} onChange={(e) => upd({ sector: e.target.value as Org["sector"] })}>
                <option value="office">Office</option>
                <option value="school">School</option>
              </Select>
            )}</Field>
            <Field label="Timezone">{(id) => (
              <Select id={id} value={f.timezone} onChange={(e) => upd({ timezone: e.target.value })}>
                {ZONES.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
              </Select>
            )}</Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label={f.sector === "office" ? "Day starts" : "Bell"}>{(id) => <Input id={id} type="time" required value={f.start_time} onChange={(e) => upd({ start_time: e.target.value })} className="num" />}</Field>
            <Field label="Grace (min)">{(id) => <Input id={id} type="number" min={0} max={240} required value={f.late_after_minutes} onChange={(e) => upd({ late_after_minutes: Number(e.target.value) })} className="num" />}</Field>
            <Field label="Day ends">{(id) => <Input id={id} type="time" required value={f.end_time} onChange={(e) => upd({ end_time: e.target.value })} className="num" />}</Field>
          </div>
          <p className="-mt-2 text-[13px] text-ink-3">Check-ins after <strong className="num text-ink-2">{lateCutoff(f)}</strong> count as late. Anyone not in by <strong className="num text-ink-2">{f.end_time}</strong> is marked absent.</p>
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold">Working days</legend>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((d, i) => {
                const on = f.working_days.includes(i);
                return (
                  <button key={d} type="button" aria-pressed={on} onClick={() => upd({ working_days: on ? f.working_days.filter((x) => x !== i) : [...f.working_days, i].sort() })}
                    className={cx("num h-9 w-12 rounded-[5px] border text-[13px] font-semibold transition-colors", on ? "border-ink bg-ink text-paper" : "border-rule-strong bg-card text-ink-2 hover:border-ink-3")}>
                    {d}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <Field label="Face match strictness" hint={`${strict < 0.37 ? "Lenient: fewer misses, slightly higher risk of a wrong match." : strict > 0.45 ? "Strict: almost no wrong matches, people may need a second try." : "Balanced: recommended for most places."} Applies to new scans at the kiosk.`}>{(id, d) => (
            <div className="flex items-center gap-3">
              <input id={id} aria-describedby={d} type="range" min={0.3} max={0.6} step={0.01} value={strict} onChange={(e) => upd({ match_threshold: Number(e.target.value) })} className="flex-1 accent-[var(--color-stamp)]" />
              <span className="num w-12 text-right text-sm font-semibold">{strict.toFixed(2)}</span>
            </div>
          )}</Field>
          <ErrorNote error={save.error} />
          <div className="flex items-center justify-end gap-3 border-t border-rule pt-4">
            {saved && <span role="status" className="text-sm font-medium text-stamp">Saved</span>}
            <Button type="submit" variant="primary" loading={save.isPending} disabled={!f.working_days.length}>Save settings</Button>
          </div>
          <p className="text-[12px] text-ink-3">{t.people} count toward attendance; admins don't.</p>
        </div>
      </Panel>
    </form>
  );
}

function Departments() {
  const { org } = useSession();
  const t = terms(org.sector);
  const qc = useQueryClient();
  const depts = useQuery({ queryKey: ["departments"], queryFn: () => api<Department[]>("/org/departments") });
  const [name, setName] = useState("");
  const [edit, setEdit] = useState<{ id: number; name: string } | null>(null);
  const done = () => qc.invalidateQueries({ queryKey: ["departments"] });
  const add = useMutation({ mutationFn: () => api("/org/departments", { body: { name } }), onSuccess: () => { setName(""); done(); } });
  const rename = useMutation({ mutationFn: (d: { id: number; name: string }) => api(`/org/departments/${d.id}`, { method: "PATCH", body: { name: d.name } }), onSuccess: () => { setEdit(null); done(); } });
  const remove = useMutation({ mutationFn: (id: number) => api(`/org/departments/${id}`, { method: "DELETE" }), onSuccess: () => { done(); qc.invalidateQueries({ queryKey: ["members"] }); } });

  return (
    <Panel title={t.groups}>
      <ul className="divide-y divide-rule">
        {depts.data?.map((d) => (
          <li key={d.id} className="flex items-center gap-2 py-2 first:pt-0">
            {edit?.id === d.id ? (
              <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); rename.mutate(edit); }}>
                <Input aria-label="New name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus className="h-8" />
                <Button size="sm" type="submit" aria-label="Save" icon={<Check className="size-3.5" />} loading={rename.isPending} />
                <Button size="sm" variant="ghost" type="button" aria-label="Cancel" icon={<X className="size-3.5" />} onClick={() => setEdit(null)} />
              </form>
            ) : (
              <>
                <span className="flex-1 text-sm font-medium">{d.name}</span>
                <span className="num text-[12px] text-ink-3">{d.members}</span>
                <Button size="sm" variant="ghost" aria-label={`Rename ${d.name}`} icon={<Pencil className="size-3.5" />} onClick={() => setEdit({ id: d.id, name: d.name })} />
                <Button size="sm" variant="ghost" aria-label={`Delete ${d.name}`} icon={<Trash2 className="size-3.5" />} onClick={() => confirm(`Delete ${d.name}? People in it stay, without a ${t.group.toLowerCase()}.`) && remove.mutate(d.id)} />
              </>
            )}
          </li>
        ))}
      </ul>
      {depts.data?.length === 0 && <p className="mb-3 text-sm text-ink-2">No {t.groups.toLowerCase()} yet. They group people on the dashboard and heatmaps.</p>}
      <form onSubmit={(e) => { e.preventDefault(); add.mutate(); }} className="mt-3 flex gap-2">
        <Input aria-label={`New ${t.group.toLowerCase()} name`} placeholder={org.sector === "office" ? "e.g. Finance" : "e.g. Grade 7-B"} value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" icon={<Plus className="size-4" />} disabled={!name.trim()} loading={add.isPending}>Add</Button>
      </form>
      <ErrorNote error={add.error ?? rename.error ?? remove.error} />
    </Panel>
  );
}

function Access() {
  const { org, refresh } = useSession();
  const rotate = useMutation({ mutationFn: () => api("/org/join-code", { method: "POST" }), onSuccess: () => refresh() });
  const revoke = useMutation({ mutationFn: () => api("/kiosk/revoke", { method: "POST" }) });
  return (
    <Panel title="Access">
      <div className="space-y-5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold">Invite code</p>
            <p className="text-ink-2">Anyone with it can request to join. You approve each request.</p>
          </div>
          <span className="flex items-center gap-2">
            <span className="num rounded-[4px] border border-rule-strong bg-paper px-2.5 py-1 font-bold tracking-[0.15em]">{org.join_code}</span>
            <Button size="sm" variant="ghost" icon={<RefreshCw className="size-3.5" />} loading={rotate.isPending} onClick={() => confirm("Make a new code? The old one stops working.") && rotate.mutate()}>New code</Button>
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-5">
          <div>
            <p className="font-semibold">Kiosk devices</p>
            <p className="text-ink-2">Sign out every kiosk, for example after a device is lost.</p>
          </div>
          <Button size="sm" variant="danger" loading={revoke.isPending} onClick={() => confirm("Sign out all kiosks? Each device will need an admin to start it again.") && revoke.mutate()}>
            {revoke.isSuccess ? "Signed out" : "Sign out all kiosks"}
          </Button>
        </div>
      </div>
    </Panel>
  );
}
