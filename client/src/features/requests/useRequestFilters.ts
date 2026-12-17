import { useSearchParams } from "react-router-dom";
import type { RequestFilters } from "../../api/endpoints/requests";
import type { RequestStatus, Priority } from "../../api/types";

// Reads list filters from the URL so views are shareable and Back works.
export function useRequestFilters(defaults: Partial<RequestFilters> = {}) {
  const [params, setParams] = useSearchParams();

  const statusParam = params.get("status");
  const parsedPage = Number(params.get("page"));
  const parsedPageSize = Number(params.get("pageSize"));
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const pageSize = Number.isSafeInteger(parsedPageSize) && parsedPageSize > 0 && parsedPageSize <= 100
    ? parsedPageSize
    : defaults.pageSize ?? 20;

  const filters: RequestFilters = {
    q: params.get("q") ?? undefined,
    // "all" is a UI-only URL sentinel that overrides a role's default filter;
    // it is omitted from the actual API query.
    status: statusParam === "all"
      ? undefined
      : (statusParam?.split(",").filter(Boolean) as RequestStatus[] | undefined) ?? defaults.status,
    priority: (params.get("priority") as Priority) ?? undefined,
    categoryId: params.get("categoryId") ?? undefined,
    assigneeId: params.get("assigneeId") ?? undefined,
    sortBy: (params.get("sortBy") as RequestFilters["sortBy"]) ?? defaults.sortBy ?? "createdAt",
    sortOrder: (params.get("sortOrder") as RequestFilters["sortOrder"]) ?? defaults.sortOrder ?? "desc",
    page,
    pageSize,
  };

  function update(patch: Partial<RequestFilters>, resetPage = true) {
    const nextParams = new URLSearchParams(params);
    const apply = (key: string, value: unknown) => {
      if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) {
        nextParams.delete(key);
      } else {
        nextParams.set(key, Array.isArray(value) ? value.join(",") : String(value));
      }
    };
    for (const [k, v] of Object.entries(patch)) {
      if (k === "status" && v === undefined && defaults.status) nextParams.set("status", "all");
      else apply(k, v);
    }
    if (resetPage && !("page" in patch)) nextParams.delete("page");
    setParams(nextParams, { replace: true });
  }

  return { filters, update };
}
