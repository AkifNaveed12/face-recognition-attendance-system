import type { Org, Sector } from "./types";

export function terms(sector: Sector) {
  return sector === "office"
    ? { person: "employee", people: "Employees", group: "Department", groups: "Departments", code: "Employee ID" }
    : { person: "student", people: "Students", group: "Class", groups: "Classes", code: "Roll number" };
}

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
const longFmt = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const shortFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

/** ISO yyyy-mm-dd -> local date without timezone drift */
export function parseDay(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}
export const fmtDay = (iso: string) => dayFmt.format(parseDay(iso));
export const fmtLong = (iso: string) => longFmt.format(parseDay(iso));
export const fmtShort = (iso: string) => shortFmt.format(parseDay(iso));
export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function pct(v: number | null | undefined) {
  return v == null ? "–" : `${Math.round(v)}%`;
}

export function relative(iso: string | null) {
  if (!iso) return "Never";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d} d ago` : shortFmt.format(new Date(iso));
}

export function lateCutoff(org: Org) {
  const [h, m] = org.start_time.split(":").map(Number);
  const t = h * 60 + m + org.late_after_minutes;
  return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
}
