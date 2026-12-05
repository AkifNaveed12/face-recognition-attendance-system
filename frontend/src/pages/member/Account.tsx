import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useSession } from "../../lib/auth";
import { terms } from "../../lib/format";
import { Button, ErrorNote, Field, Input, PageHeader, Panel } from "../../components/ui";

export default function Account() {
  const { user, org, refresh } = useSession();
  const t = terms(org.sector);
  const [name, setName] = useState(user.name);
  const [pw, setPw] = useState({ current_password: "", new_password: "", confirm: "" });
  const profile = useMutation({ mutationFn: () => api("/auth/me", { method: "PATCH", body: { name } }), onSuccess: () => refresh() });
  const password = useMutation({
    mutationFn: () => {
      if (pw.new_password !== pw.confirm) throw new Error("The new passwords don't match");
      return api("/auth/password", { body: { current_password: pw.current_password, new_password: pw.new_password } });
    },
    onSuccess: () => setPw({ current_password: "", new_password: "", confirm: "" }),
  });

  return (
    <>
      <PageHeader title="Account" />
      <div className="grid max-w-4xl gap-5 lg:grid-cols-2">
        <Panel title="Profile">
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); profile.mutate(); }} className="space-y-4">
            <Field label="Full name">{(id) => <Input id={id} required minLength={2} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}</Field>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              <dt className="text-ink-3">Email</dt><dd>{user.email}</dd>
              <dt className="text-ink-3">{t.group}</dt><dd>{user.department ?? "–"}</dd>
              <dt className="text-ink-3">{t.code}</dt><dd className="num">{user.member_code ?? "–"}</dd>
              <dt className="text-ink-3">Face</dt><dd>{user.enrolled ? "Enrolled" : "Not enrolled"}</dd>
            </dl>
            <p className="text-[13px] text-ink-3">Your admin manages your email, {t.group.toLowerCase()} and face enrollment.</p>
            <ErrorNote error={profile.error} />
            <div className="flex items-center justify-end gap-3">
              {profile.isSuccess && <span role="status" className="text-sm font-medium text-stamp">Saved</span>}
              <Button type="submit" variant="primary" loading={profile.isPending} disabled={name.trim() === user.name}>Save</Button>
            </div>
          </form>
        </Panel>
        <Panel title="Password">
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); password.mutate(); }} className="space-y-4">
            <Field label="Current password">{(id) => <Input id={id} type="password" required autoComplete="current-password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} />}</Field>
            <Field label="New password" hint="At least 8 characters.">{(id, d) => <Input id={id} aria-describedby={d} type="password" required minLength={8} autoComplete="new-password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} />}</Field>
            <Field label="Repeat new password">{(id) => <Input id={id} type="password" required minLength={8} autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />}</Field>
            <ErrorNote error={password.error} />
            <div className="flex items-center justify-end gap-3">
              {password.isSuccess && <span role="status" className="text-sm font-medium text-stamp">Password changed</span>}
              <Button type="submit" variant="primary" loading={password.isPending}>Change password</Button>
            </div>
          </form>
        </Panel>
      </div>
    </>
  );
}
