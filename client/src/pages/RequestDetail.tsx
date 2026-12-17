import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { requestsApi, usersApi } from "../api/endpoints";
import type { RequestStatus, Role } from "../api/types";
import { ApiError } from "../api/client";
import {
  Card,
  Spinner,
  StatusBadge,
  PriorityTag,
  Button,
  ErrorText,
} from "../components/ui";
import { useAuth } from "../auth/AuthContext";

// Client mirror of the server transition table, for showing the right buttons.
// The API is still the authority.
const TRANSITIONS: Record<Role, Partial<Record<RequestStatus, RequestStatus[]>>> = {
  ADMIN: {
    OPEN: ["IN_PROGRESS", "ON_HOLD", "RESOLVED", "CANCELLED"],
    IN_PROGRESS: ["ON_HOLD", "RESOLVED", "CANCELLED"],
    ON_HOLD: ["IN_PROGRESS", "CANCELLED"],
    RESOLVED: ["IN_PROGRESS", "CLOSED"],
  },
  AGENT: {
    OPEN: ["IN_PROGRESS", "ON_HOLD", "RESOLVED"],
    IN_PROGRESS: ["ON_HOLD", "RESOLVED"],
    ON_HOLD: ["IN_PROGRESS"],
  },
  CUSTOMER: {
    OPEN: ["CANCELLED"],
    RESOLVED: ["IN_PROGRESS", "CLOSED"],
  },
};

const ACTION_LABELS: Partial<Record<RequestStatus, string>> = {
  IN_PROGRESS: "Start / resume",
  ON_HOLD: "Put on hold",
  RESOLVED: "Resolve",
  CLOSED: "Confirm & close",
  CANCELLED: "Cancel",
};

export function RequestDetail() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string>();

  const { data: req, isLoading } = useQuery({
    queryKey: ["request", id],
    queryFn: () => requestsApi.get(id),
  });

  const staffQuery = useQuery({
    queryKey: ["staff"],
    queryFn: () => usersApi.listStaff(),
    enabled: user?.role === "ADMIN",
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["request", id] });
    queryClient.invalidateQueries({ queryKey: ["requests"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const onError = (err: unknown) => {
    if (err instanceof ApiError && err.code === "VERSION_CONFLICT") {
      setError("This request was changed by someone else. Reloading…");
      invalidate();
    } else {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
    }
  };

  const statusMutation = useMutation({
    mutationFn: (status: RequestStatus) =>
      requestsApi.changeStatus(id, { status, version: req!.version }),
    onSuccess: () => {
      setError(undefined);
      invalidate();
    },
    onError,
  });

  const assigneeMutation = useMutation({
    mutationFn: (assigneeId: string | null) =>
      requestsApi.changeAssignee(id, { assigneeId, version: req!.version }),
    onSuccess: () => {
      setError(undefined);
      invalidate();
    },
    onError,
  });

  if (isLoading) return <Spinner />;
  if (!req) return <ErrorText message="Request not found" />;

  const actions = user ? TRANSITIONS[user.role][req.status] ?? [] : [];
  const busy = statusMutation.isPending || assigneeMutation.isPending;

  return (
    <div>
      <Link to="/requests" className="text-sm text-indigo-600">
        ← Back to requests
      </Link>

      <div className="mt-2 flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm text-slate-400">{req.reference}</span>
            <StatusBadge status={req.status} />
            <PriorityTag priority={req.priority} />
          </div>
          <h1 className="mt-1 text-xl font-semibold text-slate-900">{req.title}</h1>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="md:col-span-2">
          <h2 className="mb-2 text-sm font-semibold uppercase text-slate-500">
            Description
          </h2>
          <p className="whitespace-pre-wrap text-slate-700">{req.description}</p>

          <h2 className="mt-6 mb-2 text-sm font-semibold uppercase text-slate-500">
            Timeline
          </h2>
          <ol className="space-y-3">
            {req.timeline.map((e) => (
              <li key={e.id} className="border-l-2 border-slate-200 pl-3 text-sm">
                <div className="font-medium text-slate-800">
                  {describeEvent(e)}
                </div>
                <div className="text-xs text-slate-400">
                  {e.actor?.name ?? "System"} ·{" "}
                  {new Date(e.createdAt).toLocaleString()}
                </div>
                {e.note && <div className="mt-1 text-slate-600">“{e.note}”</div>}
              </li>
            ))}
          </ol>
        </Card>

        <div className="space-y-4">
          <Card>
            <h2 className="mb-2 text-sm font-semibold uppercase text-slate-500">
              Details
            </h2>
            <dl className="space-y-1 text-sm">
              <Row label="Category" value={req.category} />
              <Row label="Customer" value={req.customer?.name ?? "—"} />
              <Row label="Assignee" value={req.assignee?.name ?? "Unassigned"} />
              <Row
                label="Created"
                value={new Date(req.createdAt).toLocaleDateString()}
              />
            </dl>
          </Card>

          {(actions.length > 0 || user?.role === "ADMIN") && (
            <Card>
              <h2 className="mb-2 text-sm font-semibold uppercase text-slate-500">
                Actions
              </h2>
              <ErrorText message={error} />
              <div className="flex flex-wrap gap-2">
                {actions.map((to) => (
                  <Button
                    key={to}
                    variant={to === "CANCELLED" ? "danger" : "primary"}
                    disabled={busy}
                    onClick={() => statusMutation.mutate(to)}
                  >
                    {ACTION_LABELS[to] ?? to}
                  </Button>
                ))}
              </div>

              {user?.role === "ADMIN" && (
                <div className="mt-4">
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Assign to
                  </label>
                  <select
                    value={req.assignee?.id ?? ""}
                    disabled={busy}
                    onChange={(e) =>
                      assigneeMutation.mutate(e.target.value || null)
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Unassigned</option>
                    {staffQuery.data?.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-800">{value}</dd>
    </div>
  );
}

function describeEvent(e: {
  type: string;
  fromStatus: string | null;
  toStatus: string | null;
  fromAssignee: { name: string } | null;
  toAssignee: { name: string } | null;
}): string {
  if (e.type === "CREATED") return "Request created";
  if (e.type === "STATUS_CHANGED")
    return `Status: ${e.fromStatus} → ${e.toStatus}`;
  const from = e.fromAssignee?.name ?? "Unassigned";
  const to = e.toAssignee?.name ?? "Unassigned";
  return `Assignment: ${from} → ${to}`;
}
