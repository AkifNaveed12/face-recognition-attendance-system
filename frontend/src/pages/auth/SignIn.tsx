import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { homeFor, useAuth } from "../../lib/auth";
import type { Session } from "../../lib/types";
import { Button, ErrorNote, Field, Input } from "../../components/ui";
import AuthFrame from "./AuthFrame";

export default function SignIn() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const s = await api<Session>("/auth/login", { body: { email, password }, token: null });
      signIn(s);
      nav(homeFor(s.user), { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame
      title="Sign in"
      sub="Admins land on today's register. Everyone else lands on their own attendance card."
      footer={
        <div className="space-y-2">
          <p>New organization? <Link to="/signup" className="font-semibold text-stamp underline">Create a workspace</Link></p>
          <p>Got an invite code from your admin? <Link to="/join" className="font-semibold text-stamp underline">Join a workspace</Link></p>
        </div>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Email">{(id) => <Input id={id} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <Field label="Password">{(id) => <Input id={id} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <ErrorNote error={error} />
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={!email || !password}>Sign in</Button>
      </form>
    </AuthFrame>
  );
}
