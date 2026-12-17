import { useState, useMemo, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { requestsApi } from "../api/endpoints";
import type { Category, Priority } from "../api/types";
import { ApiError } from "../api/client";
import { Button, Card, ErrorText } from "../components/ui";

const CATEGORIES: Category[] = [
  "HARDWARE",
  "SOFTWARE",
  "NETWORK",
  "ACCOUNT",
  "BILLING",
  "OTHER",
];
const PRIORITIES: Priority[] = ["LOW", "MEDIUM", "HIGH", "URGENT"];

export function NewRequest() {
  const navigate = useNavigate();
  // Generated when the form opens; stable across retries so a double submit
  // cannot create two requests.
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<Category>("HARDWARE");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [error, setError] = useState<string>();

  const mutation = useMutation({
    mutationFn: () =>
      requestsApi.create({ title, description, category, priority }, idempotencyKey),
    onSuccess: (req) => navigate(`/requests/${req.id}`),
    onError: (err) =>
      setError(err instanceof ApiError ? err.message : "Something went wrong"),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    mutation.mutate();
  };

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-4 text-xl font-semibold text-slate-900">New request</h1>
      <Card>
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Title</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              maxLength={150}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Description</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              maxLength={5000}
              rows={5}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              >
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Priority</span>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              >
                {PRIORITIES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
          </div>
          <ErrorText message={error} />
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Submitting…" : "Submit request"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
