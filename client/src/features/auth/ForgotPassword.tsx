import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { AuthLayout } from "./AuthLayout";
import { TextField } from "../../components/form";
import { Button } from "../../components/Button";
import { useForgotPasswordMutation } from "../../api/rtkApi";

const schema = z.object({ email: z.string().email("Enter a valid email") });
type Form = z.infer<typeof schema>;

export function ForgotPassword() {
  const navigate = useNavigate();
  const { register, handleSubmit, formState } = useForm<Form>({ resolver: zodResolver(schema) });
  const [forgotPassword, mutation] = useForgotPasswordMutation();

  async function onSubmit(values: Form) {
    await forgotPassword(values).unwrap().catch(() => {});
    navigate("/forgot-password/code", { state: { email: values.email } });
  }

  return (
    <AuthLayout>
      <h1 className="text-[26px] font-semibold text-ink">Reset your password</h1>
      <p className="mb-6 mt-1.5 text-[14px] text-ink-2">Enter your account email and we'll send you a 6-digit code.</p>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <TextField label="Email" type="email" autoComplete="email" error={formState.errors.email?.message} {...register("email")} />
        <Button type="submit" size="block" loading={mutation.isLoading}>{mutation.isLoading ? "Sending…" : "Send code"}</Button>
      </form>
      <p className="mt-5 text-center text-[13.5px]"><Link to="/login" className="text-ink-2 underline underline-offset-2">Back to sign in</Link></p>
    </AuthLayout>
  );
}
