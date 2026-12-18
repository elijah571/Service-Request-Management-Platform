import { useEffect, useState } from "react";
import { useQuery, useQueries, keepPreviousData } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { requestsApi, type RequestFilters } from "../../api/endpoints/requests";
import { usersApi } from "../../api/endpoints/users";
import { queryKeys } from "../../api/queryKeys";
import { useAuth } from "../../auth/AuthContext";
import { useRequestFilters } from "./useRequestFilters";
import { categoriesApi } from "../../api/endpoints/categories";
import { PageHeader, PageBody } from "../../components/PageHeader";
import { Button } from "../../components/Button";
import { Banner } from "../../components/Banner";
import { Segmented } from "../../components/Segmented";
import { FilterChip } from "../../components/FilterChip";
import { RequestTable } from "../../components/RequestTable";
import { RequestCard } from "../../components/RequestCard";
import { Pagination } from "../../components/Pagination";
import { EmptyState } from "../../components/EmptyState";
import { DelayedSkeleton } from "../../components/Skeleton";
import { STATUS_META, STATUS_ORDER, PRIORITY_ORDER, PRIORITY_META } from "../../lib/status";
import type { RequestStatus } from "../../api/types";

const ACTIVE: RequestStatus[] = ["OPEN", "IN_PROGRESS", "ON_HOLD", "RESOLVED"];
const DONE: RequestStatus[] = ["CLOSED", "CANCELLED"];

export function RequestsListPage() {
  const { user } = useAuth();
  const role = user!.role;
  const { filters, update } = useRequestFilters({
    pageSize: 20,
    ...(role === "CUSTOMER" ? { status: ACTIVE } : {}),
  });
  const [search, setSearch] = useState(filters.q ?? "");

  // Debounced search → URL.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((filters.q ?? "") !== search) update({ q: search || undefined });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const query = useQuery({
    queryKey: queryKeys.requests(filters),
    queryFn: () => requestsApi.list(filters),
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    const totalPages = query.data?.meta.totalPages;
    if (totalPages && filters.page! > totalPages) update({ page: totalPages }, false);
  }, [query.data?.meta.totalPages, filters.page, update]);

  const staffQuery = useQuery({
    queryKey: queryKeys.staff,
    queryFn: usersApi.listStaff,
    enabled: role === "ADMIN",
  });

  const customerCounts = useQueries({
    queries: [
      { queryKey: queryKeys.requests({ status: ACTIVE, pageSize: 1 }), queryFn: () => requestsApi.list({ status: ACTIVE, pageSize: 1 }), enabled: role === "CUSTOMER" },
      { queryKey: queryKeys.requests({ status: DONE, pageSize: 1 }), queryFn: () => requestsApi.list({ status: DONE, pageSize: 1 }), enabled: role === "CUSTOMER" },
      { queryKey: queryKeys.requests({ pageSize: 1 }), queryFn: () => requestsApi.list({ pageSize: 1 }), enabled: role === "CUSTOMER" },
    ],
  });

  const title = role === "CUSTOMER" ? "My requests" : role === "AGENT" ? "Assigned to me" : "All requests";
  const rows = query.data?.data ?? [];
  const meta = query.data?.meta;

  return (
    <>
      <PageHeader
        title={title}
        right={
          role === "CUSTOMER" ? (
            <Link to="/requests/new"><Button icon="plus">New request</Button></Link>
          ) : meta ? (
            <span className="text-[13px] text-ink-2">{meta.total} requests</span>
          ) : null
        }
      />
      <PageBody>
        {role === "CUSTOMER" && <CustomerControls filters={filters} update={update} search={search} setSearch={setSearch} rows={rows} counts={customerCounts.map((q) => q.data?.meta.total)} />}
        {role !== "CUSTOMER" && (
          <StaffControls
            filters={filters}
            update={update}
            search={search}
            setSearch={setSearch}
            isAdmin={role === "ADMIN"}
            staff={staffQuery.data ?? []}
          />
        )}

        {query.isLoading ? (
          <DelayedSkeleton />
        ) : query.isError ? (
          <div role="alert">
            <EmptyState title="Couldn't load requests" description="Check your connection and retry."
              action={<Button variant="secondary" onClick={() => void query.refetch()}>Try again</Button>} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyRequests role={role} filtered={hasFilters(filters)} onClear={() => update({ q: undefined, status: undefined, priority: undefined, categoryId: undefined, assigneeId: undefined })} />
        ) : (
          <>
            <div className="hidden sm:block">
              <RequestTable rows={rows} variant={role === "CUSTOMER" ? "customer" : "staff"} compact={role !== "CUSTOMER"} />
            </div>
            <div className="space-y-2 sm:hidden">
              {rows.map((r) => <RequestCard key={r.id} request={r} />)}
            </div>
            {meta && meta.totalPages > 1 && (
              <div className="mt-4">
                <Pagination page={meta.page} pageSize={meta.pageSize} total={meta.total} totalPages={meta.totalPages} onPage={(p) => update({ page: p }, false)} />
              </div>
            )}
          </>
        )}
      </PageBody>
    </>
  );
}

function hasFilters(f: RequestFilters) {
  return !!(f.q || f.status?.length || f.priority || f.categoryId || f.assigneeId);
}

function CustomerControls({ filters, update, search, setSearch, rows, counts = [] }: {
  filters: RequestFilters; update: (p: Partial<RequestFilters>) => void; search: string; setSearch: (s: string) => void;
  rows: { status: RequestStatus; reference: string }[];
  counts?: (number | undefined)[];
}) {
  const current = filters.status?.length === ACTIVE.length ? "active" : filters.status?.length === DONE.length ? "done" : "all";
  const resolved = rows.filter((r) => r.status === "RESOLVED");
  return (
    <div className="mb-4 space-y-4">
      {resolved.length > 0 && (
        <Banner tone="success" action={<Button size="sm" variant="secondary" onClick={() => update({ status: ["RESOLVED"] })}>Review{resolved.length === 1 ? ` ${resolved[0]!.reference}` : ""}</Button>}>
          <strong>{resolved.length === 1 ? "One request needs you." : `${resolved.length} requests need you.`}</strong>{" "}
          {resolved.length === 1 ? `${resolved[0]!.reference} has been fixed. Check it works, then close it.` : "They've been fixed. Check they work, then close them."}
        </Banner>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={current}
          onChange={(v) => update({ status: v === "active" ? ACTIVE : v === "done" ? DONE : undefined })}
          options={[
            { value: "active", label: `Active${counts[0] === undefined ? "" : ` ${counts[0]}`}` },
            { value: "done", label: `Done${counts[1] === undefined ? "" : ` ${counts[1]}`}` },
            { value: "all", label: `All${counts[2] === undefined ? "" : ` ${counts[2]}`}` },
          ]}
        />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search your requests"
          className="h-9 w-full rounded-md border border-line bg-surface px-3 text-[13px] sm:w-72" />
      </div>
    </div>
  );
}

function StaffControls({ filters, update, search, setSearch, isAdmin, staff }: {
  filters: RequestFilters; update: (p: Partial<RequestFilters>) => void; search: string; setSearch: (s: string) => void;
  isAdmin: boolean; staff: { id: string; name: string; pendingCount: number }[];
}) {
  const categories = useQuery({ queryKey: queryKeys.categories, queryFn: categoriesApi.list });
  const sortValue = `${filters.sortBy}:${filters.sortOrder}`;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title or description"
        className="h-[34px] w-56 rounded-md border border-line bg-surface px-3 text-[13px]" />
      <FilterChip label="Status" summary={filters.status?.length ? String(filters.status.length) : "Any"} multi
        selected={filters.status ?? []} onChange={(v) => update({ status: v as RequestStatus[] })}
        options={STATUS_ORDER.map((s) => ({ value: s, label: STATUS_META[s].label }))} />
      <FilterChip label="Priority" summary={filters.priority ? PRIORITY_META[filters.priority].label : "Any"}
        selected={filters.priority ? [filters.priority] : []} onChange={(v) => update({ priority: v[0] as RequestFilters["priority"] })}
        options={PRIORITY_ORDER.map((p) => ({ value: p, label: PRIORITY_META[p].label }))} />
      <FilterChip label="Category" summary={categories.data?.find((c) => c.id === filters.categoryId)?.name ?? "Any"}
        selected={filters.categoryId ? [filters.categoryId] : []} onChange={(v) => update({ categoryId: v[0] })}
        options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
      {isAdmin && (
        <FilterChip label="Assigned to" summary={assigneeSummary(filters.assigneeId, staff)}
          selected={filters.assigneeId ? [filters.assigneeId] : []} onChange={(v) => update({ assigneeId: v[0] })}
          options={[{ value: "unassigned", label: "Unassigned" }, ...staff.map((s) => ({ value: s.id, label: s.name, meta: `${s.pendingCount} pending` }))]} />
      )}
      <div className="ml-auto">
        <FilterChip label="Sort" summary={sortLabel(sortValue)} selected={[sortValue]}
          onChange={(v) => { const [sortBy, sortOrder] = (v[0] ?? "createdAt:desc").split(":"); update({ sortBy: sortBy as RequestFilters["sortBy"], sortOrder: sortOrder as RequestFilters["sortOrder"] }); }}
          options={[
            { value: "createdAt:desc", label: "Newest first" },
            { value: "createdAt:asc", label: "Oldest first" },
            { value: "updatedAt:desc", label: "Recently updated" },
            { value: "priority:desc", label: "Priority" },
          ]} />
      </div>
    </div>
  );
}

function assigneeSummary(id: string | undefined, staff: { id: string; name: string }[]) {
  if (!id) return "Anyone";
  if (id === "unassigned") return "Unassigned";
  return staff.find((s) => s.id === id)?.name ?? "Someone";
}
function sortLabel(v: string) {
  return { "createdAt:desc": "Newest first", "createdAt:asc": "Oldest first", "updatedAt:desc": "Recently updated", "priority:desc": "Priority" }[v] ?? "Newest first";
}

function EmptyRequests({ role, filtered, onClear }: { role: string; filtered: boolean; onClear: () => void }) {
  if (filtered) return <EmptyState title="No requests match these filters" action={<Button variant="secondary" onClick={onClear}>Clear filters</Button>} />;
  if (role === "CUSTOMER")
    return <EmptyState title="No requests yet" description="When something stops working, report it here and follow each step until it's fixed." action={<Link to="/requests/new"><Button>Report a problem</Button></Link>} />;
  if (role === "AGENT") return <EmptyState title="Your queue is clear" description="New requests assigned to you will appear here." />;
  return <EmptyState title="Everything is assigned" description="Unassigned requests will appear here." />;
}
