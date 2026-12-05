import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, tokens } from "./api";
import type { Org, Session, User } from "./types";

interface AuthState {
  user: User | null;
  org: Org | null;
  loading: boolean;
  signIn: (s: Session) => void;
  signOut: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [org, setOrg] = useState<Org | null>(null);
  const [loading, setLoading] = useState(() => !!tokens.get());
  const qc = useQueryClient();

  const refresh = useCallback(async () => {
    if (!tokens.get()) {
      setUser(null);
      setOrg(null);
      setLoading(false);
      return;
    }
    try {
      const s = await api<Omit<Session, "token">>("/auth/me");
      setUser(s.user);
      setOrg(s.org);
    } catch {
      setUser(null);
      setOrg(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const signOut = useCallback(() => {
    tokens.set(null);
    setUser(null);
    setOrg(null);
    qc.clear();
  }, [qc]);

  useEffect(() => {
    refresh();
    window.addEventListener("rollcall:signed-out", signOut);
    return () => window.removeEventListener("rollcall:signed-out", signOut);
  }, [refresh, signOut]);

  const signIn = useCallback((s: Session) => {
    tokens.set(s.token);
    setUser(s.user);
    setOrg(s.org);
  }, []);

  return <AuthContext.Provider value={{ user, org, loading, signIn, signOut, refresh }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

/** For screens that only render after sign-in. */
export function useSession() {
  const { user, org, ...rest } = useAuth();
  if (!user || !org) throw new Error("useSession used outside a signed-in route");
  return { user, org, isAdmin: user.role !== "member", ...rest };
}

export function homeFor(user: User | null) {
  if (!user) return "/signin";
  if (user.status === "pending") return "/app/pending";
  return user.role === "member" ? "/app/me" : "/app/overview";
}
