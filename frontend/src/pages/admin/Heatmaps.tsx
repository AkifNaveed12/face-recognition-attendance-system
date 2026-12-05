import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useSession } from "../../lib/auth";
import { pct, terms } from "../../lib/format";
import type { HeatCell } from "../../lib/types";
import { RateHeatmap } from "../../components/Heatmap";
import { Empty, ErrorNote, PageHeader, Panel, Segmented, Spinner } from "../../components/ui";

type Group = { id: number | null; name: string; members: number; days: HeatCell[] };

export default function Heatmaps() {
  const { org } = useSession();
  const t = terms(org.sector);
  const [days, setDays] = useState(182);
  const { data, error, isLoading } = useQuery({
    queryKey: ["heatmap", days],
    queryFn: () => api<{ groups: Group[] }>(`/analytics/heatmap?days=${days}`),
    placeholderData: (p) => p,
  });

  return (
    <>
      <PageHeader
        title="Heatmaps"
        sub={`Each square is a working day. The darker the ink, the bigger the share of the ${t.group.toLowerCase()} that showed up. An empty box means nobody came.`}
        actions={<Segmented label="Range" value={days} onChange={setDays} options={[{ value: 91, label: "3 months" }, { value: 182, label: "6 months" }, { value: 365, label: "Year" }]} />}
      />
      <ErrorNote error={error} />
      {isLoading && <Spinner />}
      {data && (data.groups[0].members === 0 ? (
        <Empty title={`No ${t.people.toLowerCase()} yet`}>Heatmaps fill in as people check in at the kiosk.</Empty>
      ) : (
        <div className="space-y-5">
          {data.groups.map((g) => {
            const worked = g.days.filter((c) => c.rate !== null && !c.pending);
            const avg = worked.length ? worked.reduce((s, c) => s + (c.rate ?? 0), 0) / worked.length : null;
            return (
              <Panel
                key={g.id ?? g.name}
                title={<h2 className="text-[15px] font-semibold">{g.name} <span className="num ml-1.5 text-[13px] font-normal text-ink-3">{g.members} {g.members === 1 ? t.person : t.people.toLowerCase()}</span></h2>}
                action={<span className="text-[13px] text-ink-2">Average <strong className="num text-ink">{pct(avg)}</strong></span>}
              >
                <RateHeatmap cells={g.days} name={g.name} />
              </Panel>
            );
          })}
        </div>
      ))}
    </>
  );
}
