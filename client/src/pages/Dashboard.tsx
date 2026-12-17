import { useQuery } from "@tanstack/react-query";
import { dashboardApi } from "../api/endpoints";
import { Card, Spinner, ErrorText } from "../components/ui";
import { ApiError } from "../api/client";

export function Dashboard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["dashboard"],
    queryFn: dashboardApi.summary,
  });

  if (isLoading) return <Spinner />;
  if (error)
    return <ErrorText message={error instanceof ApiError ? error.message : "Failed to load"} />;
  if (!data) return null;

  const stats = [
    { label: "Total", value: data.total },
    { label: "Pending", value: data.pending },
    { label: "Resolved", value: data.resolved },
    { label: "Cancelled", value: data.cancelled },
    ...(data.unassigned !== undefined
      ? [{ label: "Unassigned", value: data.unassigned }]
      : []),
  ];

  return (
    <div>
      <h1 className="mb-4 text-xl font-semibold text-slate-900">Dashboard</h1>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {stats.map((s) => (
          <Card key={s.label} className="text-center">
            <div className="text-3xl font-bold text-slate-900">{s.value}</div>
            <div className="mt-1 text-sm text-slate-500">{s.label}</div>
          </Card>
        ))}
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold uppercase text-slate-500">
        By status
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Object.entries(data.byStatus).map(([status, count]) => (
          <Card key={status} className="flex items-center justify-between">
            <span className="text-sm text-slate-600">{status.replace("_", " ")}</span>
            <span className="font-semibold">{count}</span>
          </Card>
        ))}
      </div>
    </div>
  );
}
