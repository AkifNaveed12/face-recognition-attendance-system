import { cx } from "./ui";

const TONES = {
  green: "text-stamp",
  amber: "text-late-ink",
  ink: "text-ink",
  light: "text-cloth-ink",
};

/** The rubber date stamp. `animate` re-lands it whenever `stampKey` changes. */
export function Stamp({ word, time, date, tone = "green", size = "md", animate, stampKey }: {
  word: string;
  time?: string;
  date?: string;
  tone?: keyof typeof TONES;
  size?: "sm" | "md" | "lg" | "xl";
  animate?: boolean;
  stampKey?: string | number;
}) {
  return (
    <span
      key={stampKey}
      className={cx(
        "stamp",
        TONES[tone],
        animate && "stamp-land",
        size === "sm" && "text-[11px]",
        size === "md" && "text-base",
        size === "lg" && "text-2xl",
        size === "xl" && "text-[clamp(1.75rem,5vw,3.25rem)]",
      )}
    >
      <span className="tracking-[0.18em]">{word}</span>
      {time && <span className="text-[1.9em] leading-[0.95] tracking-[0.02em]">{time}</span>}
      {date && <span className="text-[0.72em] tracking-[0.2em]">{date}</span>}
    </span>
  );
}

export function stampDate(d = new Date()) {
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
}
export function stampTime(d = new Date()) {
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
}
