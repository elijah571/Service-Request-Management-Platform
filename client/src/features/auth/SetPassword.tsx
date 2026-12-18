import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { AuthLayout } from "./AuthLayout";
import { PasswordField } from "../../components/form";
import { Button } from "../../components/Button";
import { PasswordChecklist } from "./PasswordChecklist";
import { useChangePasswordMutation } from "../../api/rtkApi";
import { ApiError } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { useToast } from "../../components/Toast";
import { homePathFor } from "../../app/home";

const schema = z
  .object({
    temporary: z.string().min(1, "Enter your temporary password"),
    password: z.string().min(8, "At least 8 characters").max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });
type Form = z.infer<typeof schema>;

export function SetPassword() {
  const navigate = useNavigate();
  const { reload, user } = useAuth();
  const toast = useToast();
  const { register, handleSubmit, watch, setError, formState } = useForm<Form>({ resolver: zodResolver(schema) });
  const [changePassword, changePasswordMutation] = useChangePasswordMutation();
  const password = watch("password") ?? "";
  const confirm = watch("confirm") ?? "";

  async function onSubmit(values: Form) {
    try {
      await changePassword({
        currentPassword: values.temporary,
        newPassword: values.password,
      }).unwrap();
      await reload();
      toast({ message: "Password saved." });
      navigate(user ? homePathFor(user.role) : "/", { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === "INVALID_CURRENT_PASSWORD")
        setError("temporary", { message: "That temporary password is incorrect." });
    }
  }

  return (
    <AuthLayout>
      <h1 className="text-[26px] font-semibold text-ink">Set your own password</h1>
      <p className="mb-6 mt-1.5 text-[14px] text-ink-2">You signed in with a temporary password. Choose a new one to continue.</p>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <PasswordField label="Temporary password" autoComplete="current-password" error={formState.errors.temporary?.message} {...register("temporary")} />
        <PasswordField label="New password" autoComplete="new-password" error={formState.errors.password?.message} {...register("password")} />
        <div>
          <PasswordField label="Confirm new password" autoComplete="new-password" error={formState.errors.confirm?.message} {...register("confirm")} />
          <PasswordChecklist password={password} confirm={confirm} showMatch />
        </div>
        <Button type="submit" size="block" loading={changePasswordMutation.isLoading}>{changePasswordMutation.isLoading ? "Saving…" : "Save password"}</Button>
      </form>
    </AuthLayout>
  );
}
