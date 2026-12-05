import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useSession } from "../../lib/auth";
import type { Calendar } from "../../lib/types";
import { AttendanceCard } from "../../components/AttendanceCard";
import { ErrorNote, PageHeader, Spinner } from "../../components/ui";
import { Stamp } from "../../components/Stamp";

export default function MyAttendance() {
  const { user, org } = useSession();
  const [range, setRange] = useState(182);
  const { data, error, isLoading } = useQuery({ queryKey: ["my-calendar", range], queryFn: () => api<Calendar>(`/me/calendar?days=${range}`), placeholderData: (p) => p });
  const today = data?.days.at(-1);

  return (
    <>
      <PageHeader
        title={`Hi, ${user.name.split(" ")[0]}`}
        sub={[org.name, user.department, user.member_code].filter(Boolean).join(" · ")}
        actions={today && (today.status === "present" || today.status === "late")
          ? <Stamp word={today.check_out ? "Out" : "In"} time={today.check_out ?? today.check_in ?? ""} date="Today" tone={today.status === "late" && !today.check_out ? "amber" : "green"} size="md" />
          : today?.status === "pending" ? <span className="text-sm text-ink-2">Not checked in yet today</span> : null}
      />
      {!user.enrolled && (
        <p className="mb-5 rounded-[5px] bg-late-tint px-4 py-3 text-sm text-late-ink">Your face isn't enrolled yet, so the kiosk can't check you in. Ask an admin to enroll you.</p>
      )}
      <ErrorNote error={error} />
      {isLoading ? <Spinner /> : data && <AttendanceCard cal={data} name={user.name} sector={org.sector} range={range} onRange={setRange} />}
    </>
  );
}
