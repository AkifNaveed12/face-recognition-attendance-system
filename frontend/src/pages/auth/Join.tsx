import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { terms } from "../../lib/format";
import type { Sector, Session } from "../../lib/types";
import { Button, ErrorNote, Field, Input, Select } from "../../components/ui";
import AuthFrame from "./AuthFrame";

type JoinInfo = { org_name: string; sector: Sector; departments: { id: number; name: string }[] };

export default function Join() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [code, setCode] = useState(params.get("code") ?? "");
  const [info, setInfo] = useState<JoinInfo | null>(null);
  const [form, setForm] = useState({ name: "", email: "", password: "", member_code: "", department_id: "" });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  async function lookup(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setInfo(await api<JoinInfo>(`/auth/join/${encodeURIComponent(code.trim())}`, { token: null }));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function join(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const s = await api<Session>("/auth/join", {
        token: null,
        body: { ...form, join_code: code, member_code: form.member_code || null, department_id: form.department_id ? Number(form.department_id) : null },
      });
      signIn(s);
      nav("/app/pending", { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const t = info ? terms(info.sector) : null;
  return (
    <AuthFrame
      title={info ? `Join ${info.org_name}` : "Join a workspace"}
      sub={info ? "An admin approves your account and enrolls your face. Then you can check in at the kiosk." : "Enter the invite code your admin gave you."}
      footer={<p>Already have an account? <Link to="/signin" className="font-semibold text-stamp underline">Sign in</Link></p>}
    >
      {!info ? (
        <form onSubmit={lookup} className="space-y-4">
          <Field label="Invite code">{(id) => <Input id={id} className="num uppercase tracking-[0.2em]" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="A1B2C3D4" autoComplete="off" />}</Field>
          <ErrorNote error={error} />
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={!code.trim()}>Continue</Button>
        </form>
      ) : (
        <form onSubmit={join} className="space-y-4">
          <Field label="Full name">{(id) => <Input id={id} required minLength={2} value={form.name} onChange={set("name")} autoComplete="name" />}</Field>
          <Field label="Email">{(id) => <Input id={id} type="email" required value={form.email} onChange={set("email")} autoComplete="email" />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`${t!.code} (optional)`}>{(id) => <Input id={id} value={form.member_code} onChange={set("member_code")} />}</Field>
            {info.departments.length > 0 && (
              <Field label={t!.group}>{(id) => (
                <Select id={id} value={form.department_id} onChange={set("department_id")}>
                  <option value="">Choose…</option>
                  {info.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </Select>
              )}</Field>
            )}
          </div>
          <Field label="Password" hint="At least 8 characters.">{(id, d) => <Input id={id} aria-describedby={d} type="password" required minLength={8} value={form.password} onChange={set("password")} autoComplete="new-password" />}</Field>
          <ErrorNote error={error} />
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy}>Request to join</Button>
          <button type="button" onClick={() => setInfo(null)} className="w-full text-center text-sm text-ink-2 underline">Use a different code</button>
        </form>
      )}
    </AuthFrame>
  );
}
