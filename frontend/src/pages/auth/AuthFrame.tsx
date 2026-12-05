import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Logo } from "../../components/ui";
import { Stamp, stampDate, stampTime } from "../../components/Stamp";

export default function AuthFrame({ title, sub, children, footer }: { title: string; sub?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Link to="/" className="self-start" aria-label="Rollcall home"><Logo /></Link>
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">
          <h1 className="display text-[2.4rem] sm:text-[2.9rem]">{title}</h1>
          {sub && <p className="mt-3 text-[15px] text-ink-2">{sub}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 border-t border-rule pt-5 text-sm text-ink-2">{footer}</div>}
        </div>
      </div>
      <aside className="relative hidden overflow-hidden bg-cloth lg:flex lg:items-center lg:justify-center">
        <div className="w-[360px] -rotate-2 rounded-[6px] bg-card p-7 shadow-[0_30px_60px_-20px_rgba(0,0,0,.55)]">
          <div className="flex items-baseline justify-between border-b-2 border-ink pb-2">
            <span className="text-[13px] font-bold uppercase tracking-[0.14em]">Attendance card</span>
            <span className="num text-[12px] text-ink-3">No. 0001</span>
          </div>
          <div className="ruled mt-1 h-[176px]" aria-hidden />
          <div className="-mt-[120px] flex justify-end pr-4">
            <Stamp word="In" time={stampTime()} date={stampDate()} size="lg" animate />
          </div>
        </div>
      </aside>
    </div>
  );
}
