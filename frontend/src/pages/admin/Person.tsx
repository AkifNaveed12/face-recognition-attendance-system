import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ScanFace } from "lucide-react";
import { api } from "../../lib/api";
import { useSession } from "../../lib/auth";
import { relative, terms } from "../../lib/format";
import type { Calendar, Department, User } from "../../lib/types";
import { AttendanceCard } from "../../components/AttendanceCard";
import { FaceCapture } from "../../components/FaceCapture";
import { Avatar, Button, ErrorNote, Field, Input, Panel, Select, Spinner } from "../../components/ui";

export default function Person() {
  const { id } = useParams();
  const { org, user: me } = useSession();
  const t = terms(org.sector);
  const [params] = useSearchParams();
  const [range, setRange] = useState(182);
  const person = useQuery({ queryKey: ["member", id], queryFn: () => api<User>(`/members/${id}`) });
  const cal = useQuery({ queryKey: ["calendar", id, range], queryFn: () => api<Calendar>(`/members/${id}/calendar?days=${range}`), enabled: person.data?.role === "member", placeholderData: (p) => p });

  if (person.isLoading) return <Spinner />;
  if (person.error || !person.data) return <ErrorNote error={person.error ?? "Not found"} />;
  const p = person.data;

  return (
    <>
      <Link to="/app/people" className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink"><ArrowLeft className="size-4" />{t.people}</Link>
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <Avatar name={p.name} size="lg" />
        <div className="min-w-0">
          <h1 className="display truncate text-[2.2rem] sm:text-[2.6rem]">{p.name}</h1>
          <p className="mt-1 text-[15px] text-ink-2">
            {[p.department ?? `No ${t.group.toLowerCase()}`, p.member_code, p.role !== "member" ? p.role : null, p.status !== "active" ? p.status : null].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          {p.role !== "member" ? (
            <Panel><p className="text-sm text-ink-2">Admins manage the workspace and aren't counted in attendance, but they can still check in at the kiosk.</p></Panel>
          ) : cal.data ? (
            <AttendanceCard cal={cal.data} name={p.name} sector={org.sector} range={range} onRange={setRange} />
          ) : <Spinner />}
        </div>
        <div className="space-y-5">
          <FacePanel person={p} autoStart={params.get("enroll") === "1"} />
          <DetailsPanel person={p} isSelf={p.id === me.id} />
        </div>
      </div>
    </>
  );
}

function FacePanel({ person, autoStart }: { person: User; autoStart: boolean }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(autoStart || !person.enrolled);
  const enroll = useMutation({
    mutationFn: (photo: Blob) => {
      const form = new FormData();
      form.append("image", photo, "face.jpg");
      return api<User>(`/members/${person.id}/face`, { form });
    },
    onSuccess: (u) => {
      qc.setQueryData(["member", String(person.id)], u);
      qc.invalidateQueries({ queryKey: ["members"] });
      setOpen(false);
    },
  });
  const remove = useMutation({
    mutationFn: () => api<User>(`/members/${person.id}/face`, { method: "DELETE" }),
    onSuccess: (u) => {
      qc.setQueryData(["member", String(person.id)], u);
      qc.invalidateQueries({ queryKey: ["members"] });
    },
  });

  return (
    <Panel title="Face" action={person.enrolled && <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-stamp-deep"><ScanFace className="size-4" />Enrolled {relative(person.enrolled_at)}</span>}>
      {person.status === "pending" && <p className="mb-3 rounded-[5px] bg-late-tint px-3 py-2 text-sm text-late-ink">Approve this person before the kiosk will recognise them.</p>}
      {open ? (
        <div className="space-y-3">
          <FaceCapture onPhoto={(b) => enroll.mutate(b)} busy={enroll.isPending} />
          <ErrorNote error={enroll.error} />
          {person.enrolled && <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-ink-2">The kiosk recognises {person.name.split(" ")[0]}. Re-enroll if their appearance changed a lot or the kiosk often misses them. Only a 128-number face signature is stored, never the photo.</p>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setOpen(true)}>Re-enroll</Button>
            <Button size="sm" variant="danger" loading={remove.isPending} onClick={() => confirm("Remove this face? They won't be able to check in until re-enrolled.") && remove.mutate()}>Remove face</Button>
          </div>
        </div>
      )}
    </Panel>
  );
}

function DetailsPanel({ person, isSelf }: { person: User; isSelf: boolean }) {
  const { org } = useSession();
  const t = terms(org.sector);
  const qc = useQueryClient();
  const nav = useNavigate();
  const depts = useQuery({ queryKey: ["departments"], queryFn: () => api<Department[]>("/org/departments") });
  const [f, setF] = useState({ name: person.name, email: person.email, member_code: person.member_code ?? "", department_id: person.department_id ? String(person.department_id) : "", role: person.role, status: person.status, password: "" });
  const [saved, setSaved] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setSaved(false); setF({ ...f, [k]: e.target.value }); };
  const locked = person.role === "owner" || isSelf;

  const save = useMutation({
    mutationFn: () => api<User>(`/members/${person.id}`, {
      method: "PATCH",
      body: {
        name: f.name, email: f.email, member_code: f.member_code,
        ...(f.department_id ? { department_id: Number(f.department_id) } : { clear_department: true }),
        ...(!locked && { role: f.role, status: f.status === "pending" ? undefined : f.status }),
        ...(f.password && { password: f.password }),
      },
    }),
    onSuccess: (u) => {
      qc.setQueryData(["member", String(person.id)], u);
      qc.invalidateQueries({ queryKey: ["members"] });
      setF((x) => ({ ...x, password: "" }));
      setSaved(true);
    },
  });
  const del = useMutation({
    mutationFn: () => api(`/members/${person.id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["members"] });
      nav("/app/people", { replace: true });
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };

  return (
    <Panel title="Details">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name">{(id) => <Input id={id} required minLength={2} value={f.name} onChange={set("name")} />}</Field>
        <Field label="Email">{(id) => <Input id={id} type="email" required value={f.email} onChange={set("email")} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.code}>{(id) => <Input id={id} value={f.member_code} onChange={set("member_code")} className="num" />}</Field>
          <Field label={t.group}>{(id) => (
            <Select id={id} value={f.department_id} onChange={set("department_id")}>
              <option value="">None</option>
              {depts.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          )}</Field>
        </div>
        {!locked && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Role">{(id) => (
              <Select id={id} value={f.role} onChange={set("role")}>
                <option value="member">{t.person[0].toUpperCase() + t.person.slice(1)}</option>
                <option value="admin">Admin</option>
              </Select>
            )}</Field>
            {person.status !== "pending" && (
              <Field label="Access">{(id) => (
                <Select id={id} value={f.status} onChange={set("status")}>
                  <option value="active">Active</option>
                  <option value="disabled">Disabled</option>
                </Select>
              )}</Field>
            )}
          </div>
        )}
        <Field label="Set a new password" hint="Leave empty to keep the current one.">{(id, d) => <Input id={id} aria-describedby={d} type="text" minLength={8} value={f.password} onChange={set("password")} autoComplete="off" className="num" />}</Field>
        <ErrorNote error={save.error ?? del.error} />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-4">
          {!locked ? <Button type="button" variant="danger" size="sm" loading={del.isPending} onClick={() => confirm(`Delete ${person.name} and all their attendance records? This can't be undone.`) && del.mutate()}>Delete</Button> : <span />}
          <div className="flex items-center gap-3">
            {saved && <span role="status" className="text-sm font-medium text-stamp">Saved</span>}
            <Button type="submit" variant="primary" loading={save.isPending}>Save changes</Button>
          </div>
        </div>
      </form>
    </Panel>
  );
}
