export const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") || "http://localhost:8000";

const TOKEN_KEY = "rollcall.token";
const KIOSK_KEY = "rollcall.kiosk";

export const tokens = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string | null) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY)),
  kiosk: () => localStorage.getItem(KIOSK_KEY),
  setKiosk: (t: string | null) => (t ? localStorage.setItem(KIOSK_KEY, t) : localStorage.removeItem(KIOSK_KEY)),
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/* The free-tier API sleeps when idle; requests that hang past 4s flip a global "waking" flag. */
let pendingSlow = 0;
const listeners = new Set<(waking: boolean) => void>();
export function onWaking(fn: (waking: boolean) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
const emit = () => listeners.forEach((l) => l(pendingSlow > 0));

function detail(body: unknown): string {
  const d = (body as { detail?: unknown })?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d) && d[0]?.msg) {
    const field = d[0].loc?.at(-1);
    const msg = String(d[0].msg).replace(/^Value error, /, "");
    return field && field !== "body" ? `${String(field).replace(/_/g, " ")}: ${msg}` : msg;
  }
  return "Something went wrong. Try again.";
}

type Opts = { method?: string; body?: unknown; token?: string | null; form?: FormData; raw?: boolean };

export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const token = opts.token === undefined ? tokens.get() : opts.token;
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";

  let slow = false;
  const timer = setTimeout(() => {
    slow = true;
    pendingSlow++;
    emit();
  }, 4000);
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method: opts.method ?? (opts.body !== undefined || opts.form ? "POST" : "GET"),
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection.");
  } finally {
    clearTimeout(timer);
    if (slow) {
      pendingSlow--;
      emit();
    }
  }

  if (res.status === 401 && token && token === tokens.get()) {
    tokens.set(null);
    window.dispatchEvent(new Event("rollcall:signed-out"));
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(res.status, detail(body));
  }
  if (opts.raw) return res as unknown as T;
  return res.json() as Promise<T>;
}

export async function download(path: string, filename: string) {
  const res = await api<Response>(path, { raw: true });
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}
