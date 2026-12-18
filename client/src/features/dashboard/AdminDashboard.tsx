import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { useQuery, useMutation } from "@tanstack/react-query";
import { dashboardApi } from "../../api/endpoints/dashboard";
import { requestsApi, type RequestFilters } from "../../api/endpoints/requests";
import { usersApi } from "../../api/endpoints/users";
import { queryKeys } from "../../api/queryKeys";
import { queryClient } from "../../app/queryClient";
import { PageHeader, PageBody } from "../../components/PageHeader";
import { LedgerStrip } from "../../components/LedgerStrip";
import { Panel, PanelHeader, PanelBody } from "../../components/Panel";
import { StatusBars } from "../../components/StatusBars";
import { RequestTable } from "../../components/RequestTable";
import { PrioritySignal } from "../../components/PrioritySignal";
import { Button } from "../../components/Button";
import { DelayedSkeleton } from "../../components/Skeleton";
import { useToast } from "../../components/Toast";
import { formatRelative, firstName } from "../../lib/format";
import type { ServiceRequest, StaffMember } from "../../api/types";

const UNASSIGNED_LINK = "/requests?assigneeId=unassigned&status=OPEN,IN_PROGRESS,ON_HOLD&sortBy=priority&sortOrder=desc";

export function AdminDashboard() {
  const navigate = useNavigate();
  const summary = useQuery({ queryKey: queryKeys.summary, queryFn: dashboardApi.summary });
  const staff = useQuery({ queryKey: queryKeys.staff, queryFn: usersApi.listStaff });
  const unassignedFilters: RequestFilters = { assigneeId: "unassigned", status: ["OPEN", "IN_PROGRESS", "ON_HOLD"], sortBy: "priority", sortOrder: "desc", pageSize: 4 };
  const unassigned = useQuery({ queryKey: queryKeys.requests(unassignedFilters), queryFn: () => requestsApi.list(unassignedFilters) });
  const recentFilters: RequestFilters = { sortBy: "updatedAt", sortOrder: "desc", pageSize: 5 };
  const recent = useQuery({ queryKey: queryKeys.requests(recentFilters), queryFn: () => requestsApi.list(recentFilters) });
  const [search, setSearch] = useState("");

  const s = summary.data;
  return (
    <>
      <PageHeader title="Dashboard" right={
        <input value={search} onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && search && navigate(`/requests?q=${encodeURIComponent(search)}`)}
          placeholder="Search all requests" className="h-9 w-full min-w-0 rounded-md border border-line bg-surface px-3 text-[13px] sm:w-72" />
      } />
      <PageBody className="space-y-6">
        {s && (
          <LedgerStrip columns={[
            { value: s.total, label: "Total requests" },
            { value: s.pending, label: "Pending", definition: "Open, in progress or on hold" },
            { value: s.unassigned ?? 0, label: "Unassigned", action: { label: "Assign now", to: UNASSIGNED_LINK } },
            { value: s.resolved, label: "Resolved", definition: "Resolved or closed" },
            { value: s.cancelled, label: "Cancelled" },
          ]} />
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel>
            <PanelHeader title="Requests by status" right={<span className="text-[12.5px] text-ink-2">In workflow order</span>} />
            <PanelBody>{s ? <StatusBars byStatus={s.byStatus} /> : <DelayedSkeleton rows={6} />}</PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Unassigned, most urgent first" right={<Link to={UNASSIGNED_LINK} className="text-[13px] text-ink underline underline-offset-2">View all {s?.unassigned ?? 0}</Link>} />
            <PanelBody>
              <ul className="space-y-3">
                {unassigned.data?.data.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <PrioritySignal priority={r.priority} />
                      <Link to={`/requests/${r.id}`} className="mt-0.5 block truncate text-[13.5px] font-medium text-ink">{r.title}</Link>
                      <div className="text-[12px] text-ink-2">{r.reference} · {firstName(r.customer.name)}, waiting {formatRelative(r.createdAt)}</div>
                    </div>
                    <InlineAssign request={r} staff={staff.data ?? []} />
                  </li>
                ))}
                {unassigned.data?.data.length === 0 && <li className="text-[13.5px] text-ink-2">Everything is assigned.</li>}
              </ul>
            </PanelBody>
          </Panel>
        </div>

        <Panel>
          <PanelHeader title="Recently updated" />
          <PanelBody className="p-0">
            {recent.data ? <RequestTable rows={recent.data.data} variant="staff" compact /> : <div className="p-4"><DelayedSkeleton rows={5} /></div>}
          </PanelBody>
        </Panel>
      </PageBody>
    </>
  );
}

function InlineAssign({ request, staff }: { request: ServiceRequest; staff: StaffMember[] }) {
  const toast = useToast();
  const mut = useMutation({
    mutationFn: (assigneeId: string) => requestsApi.changeAssignee(request.id, { assigneeId, version: request.version }),
    onSuccess: (r) => {
      toast({ message: `Assigned to ${r.assignee?.name}` });
      queryClient.invalidateQueries({ queryKey: ["requests"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.summary });
      queryClient.invalidateQueries({ queryKey: queryKeys.staff });
    },
    onError: () => toast({ message: "Couldn't assign. Reload and try again.", tone: "error" }),
  });
  const agents = staff.filter((x) => x.role === "AGENT").sort((a, b) => a.pendingCount - b.pendingCount);
  return (
    <Menu.Root>
      <Menu.Trigger asChild><Button size="sm" variant="secondary">Assign</Button></Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={6} className="z-50 w-56 rounded-[9px] border border-line bg-surface p-1.5 shadow-[0_14px_32px_rgba(21,48,42,0.16)]">
          <div className="px-2.5 pb-1 pt-1 text-[12px] text-ink-3">Agents, fewest pending first</div>
          {agents.map((a) => (
            <Menu.Item key={a.id} onSelect={() => mut.mutate(a.id)} className="flex cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-[13.5px] text-ink outline-none data-[highlighted]:bg-paper">
              {a.name} <span className="text-[12px] text-ink-2">{a.pendingCount} pending</span>
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
