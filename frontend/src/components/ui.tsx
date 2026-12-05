import { forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { Check, Clock3, Loader2, Minus, X } from "lucide-react";
import type { DayStatus } from "../lib/types";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export { cx };

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: ReactNode;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", loading, icon, className, children, disabled, ...rest }, ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-[5px] font-semibold whitespace-nowrap select-none",
        "transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:translate-y-px",
        "disabled:cursor-not-allowed disabled:opacity-55",
        size === "sm" && "h-8 px-3 text-[13px]",
        size === "md" && "h-10 px-4 text-sm",
        size === "lg" && "h-12 px-6 text-base",
        variant === "primary" && "bg-stamp text-white shadow-[0_1px_0_rgba(0,0,0,.12),0_2px_6px_-2px_rgba(22,94,58,.5)] hover:bg-stamp-deep",
        variant === "secondary" && "border border-rule-strong bg-card text-ink hover:border-ink-3 hover:bg-white",
        variant === "ghost" && "text-ink-2 hover:bg-sunk hover:text-ink",
        variant === "danger" && "border border-alert/40 bg-card text-alert hover:bg-alert-tint",
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: string; children: (id: string, describedBy?: string) => ReactNode; className?: string }) {
  const id = useId();
  const desc = error || hint ? `${id}-desc` : undefined;
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-[13px] font-semibold text-ink">{label}</label>
      {children(id, desc)}
      {(error || hint) && (
        <p id={desc} className={cx("text-[13px]", error ? "font-medium text-alert" : "text-ink-3")}>{error || hint}</p>
      )}
    </div>
  );
}

const control = "h-10 w-full rounded-[5px] border border-rule-strong bg-card px-3 text-[15px] text-ink placeholder:text-ink-3/80 transition-colors hover:border-ink-3 focus:border-stamp focus:outline-none focus:ring-2 focus:ring-stamp/25 disabled:bg-sunk disabled:text-ink-3";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cx(control, className)} {...p} />;
});

export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx(control, "appearance-none bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' fill='none' stroke='%23464b53' stroke-width='1.6'%3E%3Cpath d='m3 4.5 3 3 3-3'/%3E%3C/svg%3E\")] bg-[position:right_.75rem_center] bg-no-repeat pr-9", className)} {...p}>{children}</select>;
}

const STATUS: Record<DayStatus, { label: string; cls: string; icon: ReactNode }> = {
  present: { label: "Present", cls: "bg-stamp-tint text-stamp-deep", icon: <Check className="size-3.5" strokeWidth={2.5} /> },
  late: { label: "Late", cls: "bg-late-tint text-late-ink", icon: <Clock3 className="size-3.5" strokeWidth={2.25} /> },
  absent: { label: "Absent", cls: "border border-dashed border-ink-3/60 text-ink-2", icon: <X className="size-3.5" strokeWidth={2.25} /> },
  pending: { label: "Not in yet", cls: "border border-rule-strong text-ink-3", icon: <Minus className="size-3.5" /> },
  off: { label: "Day off", cls: "text-ink-3", icon: null },
  none: { label: "–", cls: "text-ink-3", icon: null },
};

export function StatusChip({ status, label }: { status: DayStatus; label?: string }) {
  const s = STATUS[status];
  return (
    <span className={cx("inline-flex h-6 items-center gap-1 rounded-[4px] px-2 text-[12px] font-semibold whitespace-nowrap", s.cls)}>
      {s.icon}
      {label ?? s.label}
    </span>
  );
}

export function Panel({ title, action, children, className, bodyClass }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={cx("min-w-0 rounded-[6px] border border-rule bg-card shadow-[0_1px_2px_rgba(21,23,28,.04)]", className)}>
      {(title || action) && (
        <header className="flex min-h-12 items-center justify-between gap-3 border-b border-rule px-4 py-2.5 sm:px-5">
          {typeof title === "string" ? <h2 className="text-[15px] font-semibold">{title}</h2> : title}
          {action}
        </header>
      )}
      <div className={cx("p-4 sm:p-5", bodyClass)}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="display text-[2.1rem] sm:text-[2.6rem]">{title}</h1>
        {sub && <p className="mt-2 text-[15px] text-ink-2">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[6px] border border-dashed border-rule-strong px-6 py-12 text-center">
      <p className="text-[15px] font-semibold">{title}</p>
      {children && <p className="mt-1.5 max-w-md text-sm text-ink-2">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-ink-3">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label}
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return <p role="alert" className="rounded-[5px] bg-alert-tint px-3 py-2 text-sm font-medium text-alert">{error instanceof Error ? error.message : String(error)}</p>;
}

export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cx("m-auto w-[calc(100%-2rem)] rounded-[8px] border border-rule bg-card p-0 text-ink shadow-[0_24px_60px_-12px_rgba(21,23,28,.35)] backdrop:bg-ink/35", wide ? "max-w-2xl" : "max-w-md")}
    >
      {open && (
        <div>
          <header className="flex items-center justify-between border-b border-rule px-5 py-3.5">
            <h2 className="text-base font-semibold">{title}</h2>
            <button onClick={onClose} className="rounded p-1 text-ink-3 hover:bg-sunk hover:text-ink" aria-label="Close"><X className="size-4" /></button>
          </header>
          <div className="p-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-[6px] border border-rule-strong bg-card p-0.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx("h-8 rounded-[4px] px-3 text-[13px] font-semibold transition-colors", o.value === value ? "bg-ink text-paper" : "text-ink-2 hover:text-ink")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const letters = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
  return (
    <span aria-hidden className={cx("inline-flex shrink-0 items-center justify-center rounded-[5px] border border-rule-strong bg-paper font-mono font-bold text-ink-2",
      size === "sm" && "size-8 text-[11px]", size === "md" && "size-10 text-[13px]", size === "lg" && "size-16 text-lg")}>
      {letters}
    </span>
  );
}

export function Logo({ light }: { light?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-2", light ? "text-cloth-ink" : "text-ink")}>
      <svg viewBox="0 0 28 28" className="size-7" aria-hidden>
        <rect x="2.5" y="2.5" width="23" height="23" rx="4" fill="none" stroke="currentColor" strokeWidth="2.2" transform="rotate(-6 14 14)" />
        <path d="m8.5 14.5 3.6 3.4 7.4-8" fill="none" stroke={light ? "#82bd98" : "#1f7a4d"} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="text-[1.35rem] font-extrabold tracking-[-0.03em]" style={{ fontStretch: "82%" }}>Rollcall</span>
    </span>
  );
}
