import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { dashboardApi } from "../../api/endpoints/dashboard";
import { requestsApi, type RequestFilters } from "../../api/endpoints/requests";
import { queryKeys } from "../../api/queryKeys";
import { PageHeader, PageBody } from "../../components/PageHeader";
import { LedgerStrip } from "../../components/LedgerStrip";
import { Panel, PanelHeader, PanelBody } from "../../components/Panel";
import { RequestTable } from "../../components/RequestTable";
import { DelayedSkeleton } from "../../components/Skeleton";
import { formatRelative, firstName } from "../../lib/format";

export function AgentOverview() {
  const summary = useQuery({ queryKey: queryKeys.summary, queryFn: dashboardApi.summary });
  const queueFilters: RequestFilters = { status: ["OPEN", "IN_PROGRESS", "ON_HOLD"], sortBy: "priority", sortOrder: "desc", pageSize: 10 };
  const queue = useQuery({ queryKey: queryKeys.requests(queueFilters), queryFn: () => requestsApi.list(queueFilters) });
  const waitingFilters: RequestFilters = { status: ["RESOLVED"], pageSize: 10 };
  const waiting = useQuery({ queryKey: queryKeys.requests(waitingFilters), queryFn: () => requestsApi.list(waitingFilters) });

  const s = summary.data;
  return (
    <>
      <PageHeader title="Overview" right={<span className="text-[13.5px] text-ink-2">{format(new Date(), "EEEE d MMMM")}</span>} />
      <PageBody className="space-y-6">
        {s && (
          <LedgerStrip columns={[
            { value: s.pending, label: "Pending", definition: "Open, in progress or on hold" },
            { value: s.byStatus.RESOLVED, label: "Waiting on customers", definition: "Resolved, not yet confirmed" },
            { value: s.byStatus.CLOSED, label: "Closed", definition: "Confirmed fixed" },
            { value: s.total, label: "Assigned to you", definition: "All time" },
          ]} />
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_330px]">
          <Panel>
            <PanelHeader title="Your queue, most urgent first" right={<Link to="/requests?status=OPEN,IN_PROGRESS,ON_HOLD&sortBy=priority&sortOrder=desc" className="text-[13px] text-ink underline underline-offset-2">See all assigned</Link>} />
            <PanelBody className="p-0">
              {queue.isLoading ? <div className="p-4"><DelayedSkeleton rows={4} /></div> : queue.data && queue.data.data.length > 0 ? (
                <RequestTable rows={queue.data.data} variant="staff" compact />
              ) : <p className="p-6 text-center text-[13.5px] text-ink-2">Your queue is clear.</p>}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Waiting on customers" />
            <PanelBody>
              <ul className="space-y-3">
                {waiting.data?.data.map((r) => (
                  <li key={r.id}>
                    <Link to={`/requests/${r.id}`} className="block">
                      <div className="font-mono text-[12px] text-ink-2">{r.reference}</div>
                      <div className="text-[13.5px] font-medium text-ink">{r.title}</div>
                      <div className="text-[12.5px] text-ink-2">{firstName(r.customer.name)}, resolved {formatRelative(r.updatedAt)}</div>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-[12.5px] text-ink-2">Customers close or reopen these. A reopened request comes back to your queue.</p>
            </PanelBody>
          </Panel>
        </div>
      </PageBody>
    </>
  );
}
