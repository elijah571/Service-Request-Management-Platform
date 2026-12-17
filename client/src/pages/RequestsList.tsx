import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { requestsApi, type RequestFilters } from "../api/endpoints";
import type { RequestStatus } from "../api/types";
import { Card, Spinner, StatusBadge, PriorityTag, Button } from "../components/ui";

const STATUSES: RequestStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "ON_HOLD",
  "RESOLVED",
  "CLOSED",
  "CANCELLED",
];

export function RequestsList() {
  const [filters, setFilters] = useState<RequestFilters>({ page: 1, pageSize: 10 });
  const [search, setSearch] = useState("");

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["requests", filters],
    queryFn: () => requestsApi.list(filters),
    placeholderData: keepPreviousData,
  });

  const applySearch = () =>
    setFilters((f) => ({ ...f, q: search || undefined, page: 1 }));

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-900">Requests</h1>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          placeholder="Search title or description"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && applySearch()}
          className="min-w-56 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          value={filters.status?.[0] ?? ""}
          onChange={(e) =>
            setFilters((f) => ({
              ...f,
              status: e.target.value ? [e.target.value as RequestStatus] : undefined,
              page: 1,
            }))
          }
          className="rounded-md border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace("_", " ")}
            </option>
          ))}
        </select>
        <Button variant="secondary" onClick={applySearch}>
          Search
        </Button>
      </div>

      {isLoading ? (
        <Spinner />
      ) : !data || data.data.length === 0 ? (
        <Card className="text-center text-slate-500">No requests found.</Card>
      ) : (
        <div className="space-y-2">
          {data.data.map((r) => (
            <Link key={r.id} to={`/requests/${r.id}`}>
              <Card className="flex items-center justify-between hover:border-indigo-300">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-400">{r.reference}</span>
                    <span className="font-medium text-slate-900">{r.title}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                    <PriorityTag priority={r.priority} />
                    <span>{r.category}</span>
                    <span>{r.assignee ? `→ ${r.assignee.name}` : "Unassigned"}</span>
                  </div>
                </div>
                <StatusBadge status={r.status} />
              </Card>
            </Link>
          ))}
        </div>
      )}

      {data && data.meta.totalPages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3">
          <Button
            variant="secondary"
            disabled={filters.page === 1}
            onClick={() => setFilters((f) => ({ ...f, page: (f.page ?? 1) - 1 }))}
          >
            Previous
          </Button>
          <span className="text-sm text-slate-500">
            Page {data.meta.page} of {data.meta.totalPages}
            {isFetching ? " …" : ""}
          </span>
          <Button
            variant="secondary"
            disabled={filters.page === data.meta.totalPages}
            onClick={() => setFilters((f) => ({ ...f, page: (f.page ?? 1) + 1 }))}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
