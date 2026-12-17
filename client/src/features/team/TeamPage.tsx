import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { usersApi } from "../../api/endpoints/users";
import { queryKeys } from "../../api/queryKeys";
import { PageHeader, PageBody } from "../../components/PageHeader";
import { Panel } from "../../components/Panel";
import { Button } from "../../components/Button";
import { Avatar } from "../../components/Avatar";
import { DelayedSkeleton } from "../../components/Skeleton";
import { AddAgentDialog } from "./AddAgentDialog";
import { formatDateShort } from "../../lib/format";

const TH = "bg-thead px-3.5 py-2.5 text-left text-[12.5px] font-medium text-ink-2 border-b border-line";
const TD = "px-3.5 py-3 border-b border-line-2 text-[13.5px]";

export function TeamPage() {
  const [open, setOpen] = useState(false);
  const staff = useQuery({ queryKey: queryKeys.staff, queryFn: usersApi.listStaff });

  return (
    <>
      <PageHeader title="Team" right={<Button icon="user-plus" onClick={() => setOpen(true)}>Add agent</Button>} />
      <PageBody>
        <Panel className="overflow-hidden">
          {staff.isLoading ? (
            <div className="p-4"><DelayedSkeleton rows={4} /></div>
          ) : (
            <table className="w-full" style={{ borderCollapse: "separate", borderSpacing: 0 }}>
              <thead>
                <tr><th className={TH}>Name</th><th className={TH}>Email</th><th className={TH}>Role</th><th className={TH}>Pending requests</th><th className={TH}>Added</th></tr>
              </thead>
              <tbody>
                {staff.data?.map((m) => (
                  <tr key={m.id}>
                    <td className={TD}><span className="inline-flex items-center gap-2"><Avatar name={m.name} size="sm" />{m.name}</span></td>
                    <td className={`${TD} text-ink-2`}>{m.email}</td>
                    <td className={TD}><span className="rounded bg-paper px-2 py-0.5 text-[12px] font-medium text-ink-2">{m.role === "AGENT" ? "Agent" : "Admin"}</span></td>
                    <td className={`${TD} tabular-nums`}>{m.pendingCount}</td>
                    <td className={`${TD} text-ink-2`}>{formatDateShort(m.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </PageBody>
      <AddAgentDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
