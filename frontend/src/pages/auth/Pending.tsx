import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { homeFor, useAuth } from "../../lib/auth";
import { Button, Logo } from "../../components/ui";
import { Stamp } from "../../components/Stamp";

export default function Pending() {
  const { user, org, refresh, signOut } = useAuth();
  const nav = useNavigate();

  // check back every 30s so approval lands without a manual reload
  useEffect(() => {
    const t = setInterval(refresh, 30_000);
    return () => clearInterval(t);
  }, [refresh]);
  useEffect(() => {
    if (user && user.status !== "pending") nav(homeFor(user), { replace: true });
  }, [user, nav]);

  return (
    <div className="flex min-h-dvh flex-col px-5 py-6 sm:px-10">
      <Logo />
      <div className="mx-auto flex max-w-lg flex-1 flex-col items-start justify-center gap-6 py-10">
        <Stamp word="Received" date={org?.name.toUpperCase()} tone="ink" size="lg" animate />
        <h1 className="display text-[2.6rem]">Waiting for approval</h1>
        <p className="text-[15px] text-ink-2">
          Your request to join <strong className="text-ink">{org?.name}</strong> is with the admins. Once they approve you and
          enroll your face, you can check in at the kiosk and see your attendance card here. This page checks back on its own.
        </p>
        <div className="flex gap-2">
          <Button onClick={refresh}>Check now</Button>
          <Button variant="ghost" onClick={signOut}>Sign out</Button>
        </div>
      </div>
    </div>
  );
}
