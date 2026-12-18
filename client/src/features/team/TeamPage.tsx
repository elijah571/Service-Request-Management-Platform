import { useState } from "react";
import {
  useCreateCategoryMutation,
  useGetAllCategoriesQuery,
  useGetStaffQuery,
  useUpdateCategoryMutation,
} from "../../api/rtkApi";
import { PageHeader, PageBody } from "../../components/PageHeader";
import { Panel } from "../../components/Panel";
import { Button } from "../../components/Button";
import { Avatar } from "../../components/Avatar";
import { DelayedSkeleton } from "../../components/Skeleton";
import { AddAgentDialog } from "./AddAgentDialog";
import { formatDateShort } from "../../lib/format";
import type { RequestCategory } from "../../api/types";
import { useToast } from "../../components/Toast";
import { isApiError } from "../../api/client";

const TH = "bg-thead px-3.5 py-2.5 text-left text-[12.5px] font-medium text-ink-2 border-b border-line";
const TD = "px-3.5 py-3 border-b border-line-2 text-[13.5px]";

export function TeamPage() {
  const [open, setOpen] = useState(false);
  const staff = useGetStaffQuery();

  return (
    <>
      <PageHeader title="Team" right={<Button icon="user-plus" onClick={() => setOpen(true)}>Add agent</Button>} />
      <PageBody>
        <Panel className="overflow-hidden">
          {staff.isLoading ? (
            <div className="p-4"><DelayedSkeleton rows={4} /></div>
          ) : (
            <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[680px]" style={{ borderCollapse: "separate", borderSpacing: 0 }}>
              <thead>
                <tr><th className={TH}>Name</th><th className={TH}>Email</th><th className={TH}>Role</th><th className={TH}>Pending requests</th><th className={TH}>Added</th></tr>
              </thead>
              <tbody>
                {staff.data?.map((m) => (
                  <tr key={m.id}>
                    <td className={TD}><span className="inline-flex items-center gap-2"><Avatar name={m.name} size="sm" />{m.name}</span></td>
                    <td className={`${TD} text-ink-2`}>{m.email}</td>
                    <td className={TD}><span className="rounded bg-paper px-2 py-0.5 text-[12px] font-medium text-ink-2">{m.role === "AGENT" ? "Agent" : "Admin"}</span></td>
                    <td className={`${TD} tabular-nums`}>{m.pendingCount}</td>
                    <td className={`${TD} text-ink-2`}>{formatDateShort(m.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </Panel>
        <CategoryManager />
      </PageBody>
      <AddAgentDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

function CategoryManager() {
  const toast = useToast();
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const categories = useGetAllCategoriesQuery();
  const [createCategory, create] = useCreateCategoryMutation();
  const [updateCategory, toggle] = useUpdateCategoryMutation();

  async function addCategory() {
    try {
      await createCategory({ name: name.trim() }).unwrap();
      setName(""); setError(undefined);
      toast({ message: "Category added" });
    } catch (e) {
      setError(isApiError(e) && e.code === "CATEGORY_NAME_TAKEN" ? "That category already exists." : "Couldn't add the category.");
    }
  }

  async function toggleCategory(category: RequestCategory) {
    try {
      await updateCategory({
        id: category.id,
        body: { isActive: !category.isActive },
      }).unwrap();
    } catch {
      toast({ message: "Couldn't update the category" });
    }
  }

  return (
    <section className="mt-8 space-y-3" aria-labelledby="category-settings-title">
      <div><h2 id="category-settings-title" className="text-[17px] font-semibold text-ink">Request categories</h2>
        <p className="mt-1 text-[13px] text-ink-2">Active categories are available when customers submit a request. Inactive categories stay on existing requests.</p></div>
      <Panel className="p-4">
        <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); if (name.trim().length < 2) { setError("Use at least two characters."); return; } void addCategory(); }}>
          <input aria-label="New category name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="Category name" className="h-9 min-w-56 flex-1 rounded-md border border-line bg-surface px-3 text-[13px]" />
          <Button type="submit" loading={create.isLoading}>Add category</Button>
        </form>
        {error && <p role="alert" className="mt-2 text-[12.5px] text-cancelled-text">{error}</p>}
        {categories.isError && <p role="alert" className="mt-3 text-[13px] text-cancelled-text">Categories could not be loaded.</p>}
        <ul className="mt-3 divide-y divide-line-2">
          {categories.data?.map((category) => <li key={category.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <span className="min-w-0 break-words text-[13.5px] text-ink">{category.name}{category.description && <span className="ml-2 text-ink-2">{category.description}</span>}</span>
            <Button size="sm" variant="secondary" loading={toggle.isLoading && toggle.originalArgs?.id === category.id} onClick={() => void toggleCategory(category)}>
              {category.isActive ? "Deactivate" : "Activate"}
            </Button>
          </li>)}
        </ul>
      </Panel>
    </section>
  );
}
