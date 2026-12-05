import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { BarChart3, CalendarRange, ClipboardList, FileSpreadsheet, LayoutGrid, LogOut, Menu, MonitorSmartphone, Settings, UserRound, Users, X } from "lucide-react";
import { useSession } from "../lib/auth";
import { terms } from "../lib/format";
import { Avatar, Logo, cx } from "../components/ui";

export default function AppShell() {
  const { user, org, isAdmin, signOut } = useSession();
  const t = terms(org.sector);
  const [open, setOpen] = useState(false);

  const nav = isAdmin
    ? [
        { to: "/app/overview", label: "Overview", icon: BarChart3 },
        { to: "/app/register", label: "Register", icon: ClipboardList },
        { to: "/app/people", label: t.people, icon: Users },
        { to: "/app/heatmaps", label: "Heatmaps", icon: LayoutGrid },
        { to: "/app/reports", label: "Reports", icon: FileSpreadsheet },
        { to: "/app/settings", label: "Settings", icon: Settings },
      ]
    : [
        { to: "/app/me", label: "My attendance", icon: CalendarRange },
        { to: "/app/account", label: "Account", icon: UserRound },
      ];

  const sidebar = (
    <div className="flex h-full flex-col bg-cloth text-cloth-ink">
      <div className="flex h-16 items-center justify-between px-5">
        <Logo light />
        <button className="rounded p-1.5 text-cloth-muted hover:text-cloth-ink lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="size-5" /></button>
      </div>
      <div className="mx-5 mb-4 border-t border-white/10 pt-4">
        <p className="truncate text-[15px] font-semibold">{org.name}</p>
        <p className="mt-0.5 text-[13px] text-cloth-muted">{org.sector === "office" ? "Office · check-in and check-out" : "School · morning check-in"}</p>
      </div>
      <nav aria-label="Main" className="flex-1 space-y-0.5 px-3" onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}>
        {nav.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => cx(
              "flex h-10 items-center gap-3 rounded-[5px] px-3 text-[14.5px] font-medium transition-colors",
              isActive ? "bg-card text-ink shadow-[0_1px_0_rgba(0,0,0,.25)]" : "text-cloth-muted hover:bg-white/[.07] hover:text-cloth-ink",
            )}
          >
            <Icon className="size-[18px]" strokeWidth={1.9} aria-hidden />
            {label}
          </NavLink>
        ))}
        {isAdmin && (
          <NavLink to="/kiosk" className="mt-4 flex h-10 items-center gap-3 rounded-[5px] border border-white/15 px-3 text-[14.5px] font-medium text-cloth-ink hover:bg-white/[.07]">
            <MonitorSmartphone className="size-[18px]" strokeWidth={1.9} aria-hidden />
            Open kiosk
          </NavLink>
        )}
      </nav>
      <div className="m-3 flex items-center gap-3 rounded-[6px] bg-cloth-2 p-3">
        <Avatar name={user.name} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-semibold">{user.name}</p>
          <p className="truncate text-[12px] text-cloth-muted capitalize">{user.role}</p>
        </div>
        <button onClick={signOut} className="rounded p-1.5 text-cloth-muted hover:bg-white/10 hover:text-cloth-ink" aria-label="Sign out" title="Sign out">
          <LogOut className="size-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="hidden bg-cloth lg:block"><div className="sticky top-0 h-dvh">{sidebar}</div></aside>
      <div className={cx("fixed inset-0 z-40 lg:hidden", open ? "" : "pointer-events-none")}>
        <div className={cx("absolute inset-0 bg-ink/40 transition-opacity", open ? "opacity-100" : "opacity-0")} onClick={() => setOpen(false)} />
        <div className={cx("absolute inset-y-0 left-0 w-[264px] transition-transform duration-300 ease-out-expo", open ? "translate-x-0" : "-translate-x-full")}>{sidebar}</div>
      </div>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-rule bg-paper/95 px-4 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded p-1.5 text-ink-2 hover:bg-sunk" aria-label="Open menu"><Menu className="size-5" /></button>
          <Logo />
          <span className="w-8" />
        </header>
        <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
