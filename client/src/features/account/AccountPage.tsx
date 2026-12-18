import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useChangePasswordMutation } from "../../api/rtkApi";
import { useAuth } from "../../auth/AuthContext";
import { isApiError } from "../../api/client";
import { PageHeader, PageBody } from "../../components/PageHeader";
import { Panel, PanelHeader, PanelBody } from "../../components/Panel";
import { PasswordField } from "../../components/form";
import { Button } from "../../components/Button";
import { PasswordChecklist } from "../auth/PasswordChecklist";
import { DeleteAccountDialog } from "./DeleteAccountDialog";
import { useToast } from "../../components/Toast";
import { formatDateShort } from "../../lib/format";

const schema = z
  .object({ current: z.string().min(1, "Enter your current password"), password: z.string().min(8, "At least 8 characters").max(72), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });
type Form = z.infer<typeof schema>;

export function AccountPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { register, handleSubmit, watch, setError, reset, formState } = useForm<Form>({ resolver: zodResolver(schema) });
  const password = watch("password") ?? "";
  const confirm = watch("confirm") ?? "";

  const [changePassword, mut] = useChangePasswordMutation();
  async function submit(v: Form) {
    try {
      await changePassword({
        currentPassword: v.current,
        newPassword: v.password,
      }).unwrap();
      reset();
      toast({ message: "Password changed. You've been signed out on other devices." });
    } catch (err) {
      if (isApiError(err) && err.code === "INVALID_CURRENT_PASSWORD") {
        setError("current", { message: "Your current password is incorrect." });
      }
    }
  }

  if (!user) return null;
  const roleLabel = user.role === "CUSTOMER" ? "Customer" : user.role === "AGENT" ? "Agent" : "Admin";

  return (
    <>
      <PageHeader title="Account settings" />
      <PageBody>
        <div className="mx-auto w-full max-w-[720px] space-y-4">
          <Panel>
            <PanelHeader title="Profile" />
            <PanelBody>
              <dl className="space-y-2 text-[13.5px]">
                <Fact label="Name" value={user.name} />
                <Fact label="Email" value={user.email} />
                <Fact label="Role" value={roleLabel} />
                <Fact label="Member since" value={formatDateShort(user.createdAt)} />
              </dl>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Change password" />
            <PanelBody>
              <form onSubmit={handleSubmit(submit)} className="space-y-4">
                <PasswordField label="Current password" autoComplete="current-password" error={formState.errors.current?.message} {...register("current")} />
                <PasswordField label="New password" autoComplete="new-password" error={formState.errors.password?.message} {...register("password")} />
                <div>
                  <PasswordField label="Confirm new password" autoComplete="new-password" error={formState.errors.confirm?.message} {...register("confirm")} />
                  <PasswordChecklist password={password} confirm={confirm} showMatch />
                </div>
                <Button type="submit" loading={mut.isLoading}>{mut.isLoading ? "Changing…" : "Change password"}</Button>
              </form>
            </PanelBody>
          </Panel>

          {user.role === "CUSTOMER" && (
            <Panel>
              <PanelHeader title="Delete account" />
              <PanelBody>
                <p className="text-[13.5px] text-ink-2">Delete your account and sign out everywhere. Your past requests stay on record for the support team, but your name and email are removed. This can't be undone.</p>
                <Button variant="danger" className="mt-3" onClick={() => setDeleteOpen(true)}>Delete account</Button>
              </PanelBody>
            </Panel>
          )}
        </div>
      </PageBody>
      <DeleteAccountDialog open={deleteOpen} onOpenChange={setDeleteOpen} />
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 sm:gap-4"><dt className="text-ink-2">{label}</dt><dd className="min-w-0 break-words font-medium text-ink">{value}</dd></div>;
}
