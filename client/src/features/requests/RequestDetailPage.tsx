import { useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { requestsApi } from "../../api/endpoints/requests";
import { usersApi } from "../../api/endpoints/users";
import { queryKeys } from "../../api/queryKeys";
import { queryClient } from "../../app/queryClient";
import { useAuth } from "../../auth/AuthContext";
import { ApiError } from "../../api/client";
import { useToast } from "../../components/Toast";
import { PageHeader, PageBody } from "../../components/PageHeader";
import { Panel, PanelBody } from "../../components/Panel";
import { Banner } from "../../components/Banner";
import { Button } from "../../components/Button";
import { Callout } from "../../components/Callout";
import { Modal } from "../../components/Modal";
import { TextareaField } from "../../components/form";
import { StatusPill } from "../../components/StatusPill";
import { PrioritySignal } from "../../components/PrioritySignal";
import { Avatar } from "../../components/Avatar";
import { JourneyRail } from "../../components/JourneyRail";
import { ActivityFeed } from "../../components/ActivityFeed";
import { DelayedSkeleton } from "../../components/Skeleton";
import { StatusChangePanel } from "./StatusChangePanel";
import { AssignPanel } from "./AssignPanel";
import { RequestNotAvailable } from "./RequestNotAvailable";
import { CATEGORY_META } from "../../lib/status";
import { formatDateTime, firstName } from "../../lib/format";
import type { RequestStatus } from "../../api/types";

export function RequestDetailPage() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const role = user!.role;
  const toast = useToast();
  const [conflict, setConflict] = useState<string | null>(null);
  const [assignError, setAssignError] = useState<string>();

  const query = useQuery({ queryKey: queryKeys.request(id), queryFn: () => requestsApi.get(id), retry: false });
  const staffQuery = useQuery({ queryKey: queryKeys.staff, queryFn: usersApi.listStaff, enabled: role === "ADMIN" });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.request(id) });
    queryClient.invalidateQueries({ queryKey: ["requests"] });
    queryClient.invalidateQueries({ queryKey: queryKeys.summary });
  };

  const statusMut = useMutation({
    mutationFn: (v: { status: RequestStatus; note?: string }) => requestsApi.changeStatus(id, { ...v, version: query.data!.version }),
    onSuccess: (_d, v) => {
      setConflict(null);
      toast({ message: toastFor(v.status) });
      invalidate();
    },
    onError: (err) => handleMutationError(err),
  });

  const assignMut = useMutation({
    mutationFn: (assigneeId: string | null) => requestsApi.changeAssignee(id, { assigneeId, version: query.data!.version }),
    onSuccess: (r) => {
      setAssignError(undefined);
      toast({ message: r.assignee ? `Assigned to ${r.assignee.name}` : "Unassigned" });
      invalidate();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === "INVALID_ASSIGNEE") setAssignError("Choose a staff member from the list.");
      else if (err instanceof ApiError && err.code === "REQUEST_FINALIZED") setAssignError("This request is closed, so it can't be assigned.");
      else handleMutationError(err);
    },
  });

  function handleMutationError(err: unknown) {
    if (err instanceof ApiError && err.code === "VERSION_CONFLICT") {
      setConflict(lastActor());
      invalidate();
    } else if (err instanceof ApiError && err.code === "INVALID_STATUS_TRANSITION") {
      toast({ message: "That change isn't allowed any more. The page has been refreshed.", tone: "error" });
      invalidate();
    } else {
      toast({ message: "Couldn't reach the server. Try again.", tone: "error" });
    }
  }
  function lastActor(): string {
    const events = query.data?.events ?? [];
    const ev = events[events.length - 1];
    return ev ? ev.actor.name : "Someone";
  }

  if (query.isLoading) return <><PageHeader back={backFor(role)} /><PageBody><DelayedSkeleton /></PageBody></>;
  if (query.error instanceof ApiError && query.error.status === 404) return <RequestNotAvailable role={role} />;
  if (!query.data) return <RequestNotAvailable role={role} />;

  const req = query.data;
  const pending = statusMut.isPending;

  return (
    <>
      <PageHeader back={backFor(role)} />
      <PageBody className="max-w-5xl">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-4 md:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[13.5px] text-ink-2">{req.reference}</span>
                <StatusPill status={req.status} />
                <PrioritySignal priority={req.priority} />
              </div>
              <h1 className="mt-1 text-[22px] font-semibold text-ink">{req.title}</h1>
              <p className="mt-0.5 text-[13px] text-ink-2">
                {role === "CUSTOMER" ? "You reported this on " : `${req.customer.name} reported this on `}
                {formatDateTime(req.createdAt)}
              </p>
            </div>

            {conflict && (
              <Banner tone="warning" role="alert" action={<Button size="sm" variant="secondary" onClick={() => { setConflict(null); invalidate(); }}>Reload request</Button>}>
                <strong>{conflict} updated this request a moment ago.</strong> Your change wasn't saved.
              </Banner>
            )}

            {role === "CUSTOMER" && req.status === "RESOLVED" && (
              <ConfirmFixCallout req={req} onClose={() => statusMut.mutate({ status: "CLOSED" })} onReopen={(note) => statusMut.mutate({ status: "IN_PROGRESS", note })} pending={pending} />
            )}

            <Panel><PanelBody><JourneyRail request={req} role={role} /></PanelBody></Panel>

            {(role === "AGENT" || role === "ADMIN") && (
              <StatusChangePanel request={req} role={role} pending={pending} onChangeStatus={(status, note) => statusMut.mutate({ status, note })} />
            )}

            {role === "ADMIN" && (
              <AssignPanel request={req} staff={staffQuery.data ?? []} currentUserId={user!.id} pending={assignMut.isPending} error={assignError} onAssign={(a) => assignMut.mutate(a)} />
            )}

            <Panel>
              <PanelBody>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold text-ink">Activity</h2>
                  <span className="text-[12.5px] text-ink-2">Newest first</span>
                </div>
                <ActivityFeed events={req.events ?? []} />
              </PanelBody>
            </Panel>
          </div>

          <div className="space-y-4">
            {role !== "CUSTOMER" && (
              <Panel><PanelBody>
                <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-2">Customer</h2>
                <div className="flex items-center gap-2"><Avatar name={req.customer.name} size="sm" />
                  <div><div className="text-[14px] text-ink">{req.customer.name}</div>{req.customer.email && <div className="text-[12.5px] text-ink-2">{req.customer.email}</div>}</div>
                </div>
              </PanelBody></Panel>
            )}
            <Panel><PanelBody>
              <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-2">Details</h2>
              <dl className="space-y-1.5 text-[13px]">
                <Fact label="Reference" value={req.reference} />
                <Fact label="Status" value={req.status.replace("_", " ")} />
                <Fact label="Priority" value={req.priority} />
                <Fact label="Category" value={CATEGORY_META[req.category]?.label ?? req.category} />
                <Fact label="Assigned to" value={req.assignee?.name ?? "Unassigned"} />
                <Fact label="Submitted" value={formatDateTime(req.createdAt)} />
                <Fact label="Last update" value={formatDateTime(req.updatedAt)} />
              </dl>
            </PanelBody></Panel>
            <Panel><PanelBody>
              <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-2">Description</h2>
              <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink">{req.description}</p>
            </PanelBody></Panel>
            {role === "CUSTOMER" && req.status === "OPEN" && (
              <CustomerCancel onConfirm={(reason) => statusMut.mutate({ status: "CANCELLED", note: reason || undefined })} pending={pending} />
            )}
          </div>
        </div>
      </PageBody>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-4"><dt className="text-ink-2">{label}</dt><dd className="text-right font-medium text-ink">{value}</dd></div>;
}

function backFor(role: string) {
  return { to: "/requests", label: role === "CUSTOMER" ? "My requests" : role === "AGENT" ? "Assigned to me" : "All requests" };
}
function toastFor(status: RequestStatus): string {
  return { IN_PROGRESS: "Work started", ON_HOLD: "Put on hold", RESOLVED: "Marked resolved", CLOSED: "Request closed", CANCELLED: "Request cancelled", OPEN: "Updated" }[status];
}

function ConfirmFixCallout({ req, onClose, onReopen, pending }: { req: { assignee: { name: string } | null; updatedAt: string }; onClose: () => void; onReopen: (note?: string) => void; pending: boolean }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const agent = req.assignee ? firstName(req.assignee.name) : "An engineer";
  return (
    <>
      <Callout title={`${agent} marked this as fixed on ${formatDateTime(req.updatedAt)}`}
        actions={<><Button loading={pending} onClick={onClose}>Close request</Button><Button variant="secondary" onClick={() => setOpen(true)}>Reopen request</Button></>}>
        Check that everything works. If it does, close the request. If not, reopen it and {agent} will pick it up again.
      </Callout>
      <Modal open={open} onOpenChange={setOpen} title="Reopen this request?"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={pending} onClick={() => { setOpen(false); onReopen(note || undefined); }}>Reopen request</Button></>}>
        <TextareaField label="What's still not working?" optional rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </Modal>
    </>
  );
}

function CustomerCancel({ onConfirm, pending }: { onConfirm: (reason: string) => void; pending: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <>
      <Button variant="danger" className="w-full" onClick={() => setOpen(true)}>Cancel request</Button>
      <Modal open={open} onOpenChange={setOpen} title="Cancel this request?"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Keep request</Button><Button variant="danger-solid" loading={pending} onClick={() => { setOpen(false); onConfirm(reason); }}>Cancel request</Button></>}>
        <TextareaField label="Reason" optional rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Modal>
    </>
  );
}
