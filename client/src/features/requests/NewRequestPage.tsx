import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { requestsApi } from "../../api/endpoints/requests";
import { categoriesApi } from "../../api/endpoints/categories";
import { queryKeys } from "../../api/queryKeys";
import { queryClient } from "../../app/queryClient";
import { PageHeader, PageBody } from "../../components/PageHeader";
import { Panel, PanelBody } from "../../components/Panel";
import { TextField, TextareaField, SelectField } from "../../components/form";
import { Button } from "../../components/Button";
import { PrioritySignal } from "../../components/PrioritySignal";
import { useToast } from "../../components/Toast";
import { ApiError } from "../../api/client";
import { PRIORITY_ORDER } from "../../lib/status";
import type { Priority } from "../../api/types";
import { cn } from "../../lib/cn";

const schema = z.object({
  title: z.string().min(3, "Add a title of at least 3 characters").max(150),
  categoryId: z.string().min(1, "Choose a category"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]),
  description: z.string().min(10, "Describe the problem in at least 10 characters").max(5000),
});
type Form = z.infer<typeof schema>;

const PRIORITY_DESC: Record<Priority, string> = {
  LOW: "A request or advice. No one is blocked.",
  MEDIUM: "One person is affected, or there is a workaround.",
  HIGH: "Many people are affected.",
  URGENT: "Your business has stopped.",
};

export function NewRequestPage() {
  const navigate = useNavigate();
  const toast = useToast();
  // One idempotency key for the life of this form, so a double tap is harmless.
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);
  const categories = useQuery({ queryKey: queryKeys.categories, queryFn: categoriesApi.list });
  const { register, handleSubmit, watch, setValue, setError, formState } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { priority: "MEDIUM", categoryId: "" },
  });
  const title = watch("title") ?? "";
  const description = watch("description") ?? "";
  const priority = watch("priority");
  const [serverError, setServerError] = useState<string>();

  const mutation = useMutation({
    mutationFn: (values: Form) => requestsApi.create(values, idempotencyKey),
    onSuccess: (req) => {
      queryClient.invalidateQueries({ queryKey: ["requests"] });
      toast({ message: `Request submitted: ${req.reference}`, action: { label: "View", onClick: () => navigate(`/requests/${req.id}`) } });
      navigate(`/requests/${req.id}`);
    },
    onError: (err) => {
      if (err instanceof ApiError && err.details) {
        for (const d of err.details) {
          const field = (d.field ?? d.path) as keyof Form | undefined;
          if (field) setError(field, { message: d.message });
        }
      } else setServerError("Couldn't submit the request. Try again.");
    },
  });

  return (
    <>
      <PageHeader back={{ to: "/requests", label: "My requests" }} title="Report a problem" />
      <PageBody className="mx-auto w-full max-w-4xl">
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <Panel>
            <PanelBody>
              <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
                <TextField label="Title" help="A short summary, like a message subject." counter={{ value: title.length, max: 150 }}
                  error={formState.errors.title?.message} {...register("title")} />
                <SelectField label="Category" error={formState.errors.categoryId?.message} {...register("categoryId")}>
                  <option value="" disabled>Choose a category</option>
                  {categories.data?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </SelectField>
                {categories.isError && <p role="alert" className="text-[12.5px] text-cancelled-text">Categories could not be loaded. Refresh the page and try again.</p>}

                <fieldset>
                  <legend className="mb-1.5 text-[13px] font-medium text-ink">How urgent is it?</legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {PRIORITY_ORDER.map((p) => (
                      <button type="button" key={p} onClick={() => setValue("priority", p, { shouldValidate: true })}
                        className={cn("rounded-lg border px-3 py-2.5 text-left", priority === p ? "border-ink shadow-[inset_0_0_0_1px_var(--color-ink)]" : "border-line")}>
                        <span className="flex items-center gap-2"><PrioritySignal priority={p} /></span>
                        <span className="mt-1 block text-[12.5px] text-ink-2">{PRIORITY_DESC[p]}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>

                <TextareaField label="What's happening?" rows={5} help="When it started, what you see, and who is affected."
                  counter={{ value: description.length, max: 5000 }} error={formState.errors.description?.message} {...register("description")} />

                {serverError && <p className="text-[12.5px] text-cancelled-text">{serverError}</p>}

                <div className="flex items-center gap-3">
                  <Button type="submit" loading={mutation.isPending}>{mutation.isPending ? "Submitting…" : "Submit request"}</Button>
                  <Button type="button" variant="ghost" onClick={() => navigate("/requests")}>Cancel</Button>
                </div>
                {mutation.isPending && <p className="text-[12.5px] text-ink-2">Keep this page open. Tapping again won't create a duplicate.</p>}
              </form>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelBody>
              <h2 className="text-[15px] font-semibold text-ink">Tips for a quick fix</h2>
              <div className="mt-2 space-y-3 text-[13.5px] text-ink-2">
                <p><strong className="text-ink">Say where.</strong> Which branch, office or computer.</p>
                <p><strong className="text-ink">Say since when.</strong> "This morning after the update" helps the engineer start in the right place.</p>
                <p><strong className="text-ink">One problem per request.</strong> Two problems may need two different engineers.</p>
              </div>
            </PanelBody>
          </Panel>
        </div>
      </PageBody>
    </>
  );
}
