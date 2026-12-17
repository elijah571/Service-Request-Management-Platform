import { useSearchParams } from "react-router-dom";
import type { RequestFilters } from "../../api/endpoints/requests";
import type { RequestStatus, Priority, Category } from "../../api/types";

// Reads list filters from the URL so views are shareable and Back works.
export function useRequestFilters(defaults: Partial<RequestFilters> = {}) {
  const [params, setParams] = useSearchParams();

  const filters: RequestFilters = {
    q: params.get("q") ?? undefined,
    status: (params.get("status")?.split(",").filter(Boolean) as RequestStatus[] | undefined) ?? defaults.status,
    priority: (params.get("priority") as Priority) ?? undefined,
    category: (params.get("category") as Category) ?? undefined,
    assigneeId: params.get("assigneeId") ?? undefined,
    sortBy: (params.get("sortBy") as RequestFilters["sortBy"]) ?? defaults.sortBy ?? "createdAt",
    sortOrder: (params.get("sortOrder") as RequestFilters["sortOrder"]) ?? defaults.sortOrder ?? "desc",
    page: Number(params.get("page") ?? 1),
    pageSize: defaults.pageSize ?? 20,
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
    for (const [k, v] of Object.entries(patch)) apply(k, v);
    if (resetPage && !("page" in patch)) nextParams.delete("page");
    setParams(nextParams, { replace: true });
  }

  return { filters, update };
}
