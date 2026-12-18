import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { AuthLayout } from "./AuthLayout";
import { PasswordField } from "../../components/form";
import { Button } from "../../components/Button";
import { PasswordChecklist } from "./PasswordChecklist";
import { useResetPasswordMutation } from "../../api/rtkApi";
import { ApiError } from "../../api/client";

const schema = z
  .object({
    password: z.string().min(8, "At least 8 characters").max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });
type Form = z.infer<typeof schema>;

export function NewPassword() {
  const navigate = useNavigate();
  const location = useLocation();
  const resetToken = (location.state as { resetToken?: string } | null)?.resetToken;
  const { register, handleSubmit, watch, formState } = useForm<Form>({ resolver: zodResolver(schema) });
  const [resetPassword, resetMutation] = useResetPasswordMutation();
  const password = watch("password") ?? "";
  const confirm = watch("confirm") ?? "";

  if (!resetToken) return <Navigate to="/forgot-password" replace />;

  async function onSubmit(values: Form) {
    try {
      await resetPassword({ resetToken: resetToken!, password: values.password }).unwrap();
      navigate("/login?reason=reset", { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === "RESET_TOKEN_INVALID")
        navigate("/forgot-password", { replace: true });
    }
  }

  return (
    <AuthLayout>
      <h1 className="text-[26px] font-semibold text-ink">Choose a new password</h1>
      <p className="mb-6 mt-1.5 text-[14px] text-ink-2">You'll be signed out on all devices after this.</p>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <PasswordField label="New password" autoComplete="new-password" error={formState.errors.password?.message} {...register("password")} />
        <div>
          <PasswordField label="Confirm new password" autoComplete="new-password" error={formState.errors.confirm?.message} {...register("confirm")} />
          <PasswordChecklist password={password} confirm={confirm} showMatch />
        </div>
        <Button type="submit" size="block" loading={resetMutation.isLoading}>{resetMutation.isLoading ? "Resetting…" : "Reset password"}</Button>
      </form>
    </AuthLayout>
  );
}
