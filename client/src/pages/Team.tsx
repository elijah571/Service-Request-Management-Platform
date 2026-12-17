import { useState, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { usersApi } from "../api/endpoints";
import { ApiError } from "../api/client";
import { Card, Spinner, Button, ErrorText } from "../components/ui";

export function Team() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();

  const { data: staff, isLoading } = useQuery({
    queryKey: ["staff"],
    queryFn: () => usersApi.listStaff(),
  });

  const mutation = useMutation({
    mutationFn: () => usersApi.createAgent({ name, email, password }),
    onSuccess: () => {
      setName("");
      setEmail("");
      setPassword("");
      setError(undefined);
      queryClient.invalidateQueries({ queryKey: ["staff"] });
    },
    onError: (err) =>
      setError(err instanceof ApiError ? err.message : "Something went wrong"),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    mutation.mutate();
  };

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <div>
        <h1 className="mb-4 text-xl font-semibold text-slate-900">Team</h1>
        {isLoading ? (
          <Spinner />
        ) : (
          <div className="space-y-2">
            {staff?.map((s) => (
              <Card key={s.id} className="flex items-center justify-between">
                <div>
                  <div className="font-medium text-slate-900">{s.name}</div>
                  <div className="text-xs text-slate-500">{s.email}</div>
                </div>
                <span className="text-xs font-semibold text-slate-500">{s.role}</span>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 className="mb-4 text-xl font-semibold text-slate-900">Add an agent</h2>
        <Card>
          <form onSubmit={submit} className="space-y-3">
            <input
              placeholder="Full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Temporary password (min 8)"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            <ErrorText message={error} />
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Creating…" : "Create agent"}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
