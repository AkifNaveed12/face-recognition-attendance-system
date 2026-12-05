import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Building2, School } from "lucide-react";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import type { Sector, Session } from "../../lib/types";
import { Button, ErrorNote, Field, Input, cx } from "../../components/ui";
import AuthFrame from "./AuthFrame";

const SECTORS: { value: Sector; title: string; body: string; icon: typeof School }[] = [
  { value: "office", title: "Office", body: "Check in on arrival, check out when leaving. Tracks hours and late arrivals.", icon: Building2 },
  { value: "school", title: "School", body: "One morning check-in. Tracks present, late and absent by class.", icon: School },
];

export default function SignUp() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [sector, setSector] = useState<Sector>(params.get("sector") === "school" ? "school" : "office");
  const [form, setForm] = useState({ org_name: "", name: "", email: "", password: "" });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const s = await api<Session>("/auth/signup", { body: { ...form, sector, timezone }, token: null });
      signIn(s);
      nav("/app/settings?welcome=1", { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame
      title="Create a workspace"
      sub="You'll be the owner. Add your people and open a kiosk once you're in."
      footer={<p>Already have an account? <Link to="/signin" className="font-semibold text-stamp underline">Sign in</Link></p>}
    >
      <form onSubmit={submit} className="space-y-5">
        <fieldset>
          <legend className="mb-2 text-[13px] font-semibold">How does attendance work at your place?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {SECTORS.map(({ value, title, body, icon: Icon }) => (
              <label key={value} className={cx(
                "relative cursor-pointer rounded-[6px] border bg-card p-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-stamp",
                sector === value ? "border-stamp ring-1 ring-stamp" : "border-rule-strong hover:border-ink-3",
              )}>
                <input type="radio" name="sector" value={value} checked={sector === value} onChange={() => setSector(value)} className="sr-only" />
                <span className="flex items-center gap-2 text-[15px] font-semibold"><Icon className="size-4" aria-hidden />{title}</span>
                <span className="mt-1 block text-[13px] leading-snug text-ink-2">{body}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Field label={sector === "office" ? "Company name" : "School name"}>{(id) => <Input id={id} required minLength={2} value={form.org_name} onChange={set("org_name")} autoComplete="organization" />}</Field>
        <Field label="Your name">{(id) => <Input id={id} required minLength={2} value={form.name} onChange={set("name")} autoComplete="name" />}</Field>
        <Field label="Work email">{(id) => <Input id={id} type="email" required value={form.email} onChange={set("email")} autoComplete="email" />}</Field>
        <Field label="Password" hint="At least 8 characters.">{(id, d) => <Input id={id} aria-describedby={d} type="password" required minLength={8} value={form.password} onChange={set("password")} autoComplete="new-password" />}</Field>
        <ErrorNote error={error} />
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy}>Create workspace</Button>
      </form>
    </AuthFrame>
  );
}
