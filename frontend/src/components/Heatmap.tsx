import { useMemo, useState, type KeyboardEvent } from "react";
import { fmtDay, parseDay } from "../lib/format";
import type { CalendarDay, HeatCell } from "../lib/types";

const CELL = 12;
const GAP = 3;
const LEFT = 30;
const TOP = 18;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Cell = { date: string; fill: string; stroke?: string; dash?: boolean; label: string };

function layout(cells: Cell[]) {
  if (!cells.length) return { placed: [], weeks: 0, months: [] as { x: number; label: string }[] };
  const first = parseDay(cells[0].date);
  const offset = (first.getDay() + 6) % 7; // Monday-first rows
  const placed = cells.map((c, i) => {
    const slot = i + offset;
    return { ...c, col: Math.floor(slot / 7), row: slot % 7 };
  });
  const months: { x: number; label: string }[] = [];
  let last = -1;
  for (const p of placed) {
    const m = parseDay(p.date).getMonth();
    if (m !== last && p.row === 0) {
      months.push({ x: LEFT + p.col * (CELL + GAP), label: MONTHS[m] });
      last = m;
    } else if (last === -1) last = m;
  }
  return { placed, weeks: placed.at(-1)!.col + 1, months };
}

function Grid({ cells, label, legend }: { cells: Cell[]; label: string; legend: React.ReactNode }) {
  const { placed, weeks, months } = useMemo(() => layout(cells), [cells]);
  const [active, setActive] = useState<number | null>(null);
  const width = LEFT + weeks * (CELL + GAP);
  const height = TOP + 7 * (CELL + GAP);
  const shown = active ?? placed.length - 1;

  function onKey(e: KeyboardEvent) {
    const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1, Home: -9999, End: 9999 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    setActive((a) => Math.min(placed.length - 1, Math.max(0, (a ?? placed.length - 1) + step)));
  }

  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: "100%", minWidth: width * 0.8, maxWidth: width * 1.25 }}
          role="img"
          aria-label={label}
          tabIndex={0}
          onKeyDown={onKey}
          onMouseLeave={() => setActive(null)}
          className="block rounded-[3px]"
        >
          {months.map((m, i) => (
            <text key={i} x={m.x} y={11} className="fill-ink-3 text-[10px]" style={{ fontFamily: "var(--font-mono)" }}>{m.label}</text>
          ))}
          {["Mon", "Wed", "Fri"].map((d, i) => (
            <text key={d} x={0} y={TOP + (i * 2) * (CELL + GAP) + CELL - 2} className="fill-ink-3 text-[10px]" style={{ fontFamily: "var(--font-mono)" }}>{d}</text>
          ))}
          {placed.map((c, i) => (
            <rect
              key={c.date}
              x={LEFT + c.col * (CELL + GAP)}
              y={TOP + c.row * (CELL + GAP)}
              width={CELL}
              height={CELL}
              rx={2}
              fill={c.fill}
              stroke={i === active ? "var(--color-ink)" : c.stroke ?? "none"}
              strokeWidth={i === active ? 1.5 : 1}
              strokeDasharray={c.dash && i !== active ? "2 2" : undefined}
              onMouseEnter={() => setActive(i)}
            >
              <title>{c.label}</title>
            </rect>
          ))}
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-[12px] text-ink-2">
        <p aria-live="polite" className="num min-h-4">{placed[shown]?.label}</p>
        {legend}
      </div>
    </div>
  );
}

const swatch = (fill: string, stroke?: string, dash?: boolean) => (
  <svg width={11} height={11} aria-hidden><rect x={0.5} y={0.5} width={10} height={10} rx={2} fill={fill} stroke={stroke ?? "none"} strokeDasharray={dash ? "2 2" : undefined} /></svg>
);

/** One person's year: each day is a stamp, a late stamp, or an empty box. */
export function MemberHeatmap({ days, name }: { days: CalendarDay[]; name: string }) {
  const cells = useMemo<Cell[]>(() => days.map((d) => {
    const when = fmtDay(d.date);
    switch (d.status) {
      case "present": return { date: d.date, fill: "var(--color-h4)", label: `${when} · Present · in ${d.check_in}${d.check_out ? `, out ${d.check_out}` : ""}` };
      case "late": return { date: d.date, fill: "var(--color-late)", label: `${when} · Late · in ${d.check_in}${d.check_out ? `, out ${d.check_out}` : ""}` };
      case "absent": return { date: d.date, fill: "var(--color-card)", stroke: "var(--color-ink-3)", label: `${when} · Absent` };
      case "pending": return { date: d.date, fill: "var(--color-card)", stroke: "var(--color-ink-3)", dash: true, label: `${when} · Not in yet` };
      case "off": return { date: d.date, fill: "var(--color-h0)", label: `${when} · Day off` };
      default: return { date: d.date, fill: "var(--color-sunk)", label: `${when} · Not tracked` };
    }
  }), [days]);
  const counted = days.filter((d) => ["present", "late", "absent"].includes(d.status)).length;
  const attended = days.filter((d) => d.status === "present" || d.status === "late").length;
  return (
    <Grid
      cells={cells}
      label={`${name}: attended ${attended} of ${counted} working days. Use arrow keys to read each day.`}
      legend={
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">{swatch("var(--color-h4)")}Present</span>
          <span className="flex items-center gap-1.5">{swatch("var(--color-late)")}Late</span>
          <span className="flex items-center gap-1.5">{swatch("var(--color-card)", "var(--color-ink-3)")}Absent</span>
          <span className="flex items-center gap-1.5">{swatch("var(--color-h0)")}Off</span>
        </span>
      }
    />
  );
}

const LEVELS = ["var(--color-h1)", "var(--color-h2)", "var(--color-h3)", "var(--color-h4)", "var(--color-h5)"];
function level(rate: number) {
  if (rate >= 100) return 4;
  if (rate >= 85) return 3;
  if (rate >= 65) return 2;
  if (rate >= 40) return 1;
  return 0;
}

/** A group's year: ink density is the share of people who showed up. */
export function RateHeatmap({ cells: raw, name }: { cells: HeatCell[]; name: string }) {
  const cells = useMemo<Cell[]>(() => raw.map((c) => {
    const when = fmtDay(c.date);
    if (c.rate === null) return { date: c.date, fill: "var(--color-h0)", label: `${when} · No working day` };
    if (c.pending) return { date: c.date, fill: c.attended ? LEVELS[level(c.rate)] : "var(--color-card)", stroke: "var(--color-ink-3)", dash: true, label: `${when} · ${c.attended} of ${c.expected} in so far` };
    if (c.attended === 0) return { date: c.date, fill: "var(--color-card)", stroke: "var(--color-ink-3)", label: `${when} · Nobody attended (0 of ${c.expected})` };
    return { date: c.date, fill: LEVELS[level(c.rate)], label: `${when} · ${Math.round(c.rate)}% · ${c.attended} of ${c.expected} attended` };
  }), [raw]);
  const working = raw.filter((c) => c.rate !== null && !c.pending);
  const avg = working.length ? Math.round(working.reduce((s, c) => s + (c.rate ?? 0), 0) / working.length) : null;
  return (
    <Grid
      cells={cells}
      label={`${name}: average attendance ${avg ?? "unknown"} percent. Use arrow keys to read each day.`}
      legend={
        <span className="flex items-center gap-1.5">
          <span>0%</span>
          {swatch("var(--color-card)", "var(--color-ink-3)")}
          {LEVELS.map((l) => <span key={l}>{swatch(l)}</span>)}
          <span>100%</span>
        </span>
      }
    />
  );
}
