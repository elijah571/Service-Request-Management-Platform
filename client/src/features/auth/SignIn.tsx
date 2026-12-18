import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AuthLayout } from "./AuthLayout";
import { Brand } from "./Brand";
import { TextField, PasswordField } from "../../components/form";
import { Button } from "../../components/Button";
import { Banner } from "../../components/Banner";
import {
  useLoginMutation,
  useResendVerificationEmailMutation,
} from "../../api/rtkApi";
import { ApiError } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { homePathFor } from "../../app/home";

const schema = z.object({ email: z.string().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });
type Form = z.infer<typeof schema>;

export function SignIn() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [banner, setBanner] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<Form>({ resolver: zodResolver(schema) });
  const [login, loginMutation] = useLoginMutation();
  const [resendVerificationEmail] = useResendVerificationEmailMutation();

  const reason = params.get("reason");
  const next = params.get("next");

  async function onSubmit(values: Form) {
    setBanner(null);
    try {
      const user = await login(values).unwrap();
      setUser(user);
      if (user.mustChangePassword) navigate("/set-password", { replace: true });
      else navigate(next ?? homePathFor(user.role), { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_NOT_VERIFIED") {
        void resendVerificationEmail({ email: values.email });
        navigate("/verify-email", { state: { email: values.email, info: true } });
        return;
      }
      if (err instanceof ApiError && (err.code === "RATE_LIMITED" || err.status === 429))
        setBanner("Too many attempts. Try again in 15 minutes.");
      else setBanner("Email or password is incorrect.");
    }
  }

  return (
    <AuthLayout>
      <div className="mb-6 min-[900px]:hidden"><Brand /></div>
      <h1 className="text-[26px] font-semibold text-ink">Sign in</h1>
      <p className="mb-6 mt-1.5 text-[14px] text-ink-2">Use the email you registered with.</p>

      <div className="space-y-3">
        {reason === "expired" && <Banner tone="info">Your session ended. Sign in again to continue.</Banner>}
        {reason === "reset" && <Banner tone="success">Password reset. Sign in with your new password.</Banner>}
        {reason === "deleted" && <Banner tone="info">Your account has been deleted.</Banner>}
        {banner && <Banner tone={banner.startsWith("Too many") ? "error" : "info"} role="alert">{banner}</Banner>}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4">
        <TextField label="Email" type="email" autoComplete="email" error={formState.errors.email?.message} {...register("email")} />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          labelRight={<Link to="/forgot-password" className="text-[13px] text-ink-2 underline underline-offset-2">Forgot password?</Link>}
          error={formState.errors.password?.message}
          {...register("password")}
        />
        <Button type="submit" size="block" loading={loginMutation.isLoading}>
          {loginMutation.isLoading ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <p className="mt-5 text-center text-[13.5px] text-ink-2">
        New here? <Link to="/register" className="font-medium text-ink underline underline-offset-2">Create an account</Link>
      </p>
    </AuthLayout>
  );
}
