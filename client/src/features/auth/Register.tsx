import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { AuthLayout } from "./AuthLayout";
import { Brand } from "./Brand";
import { TextField, PasswordField } from "../../components/form";
import { Button } from "../../components/Button";
import { PasswordChecklist } from "./PasswordChecklist";
import { useRegisterMutation } from "../../api/rtkApi";
import { ApiError } from "../../api/client";

const schema = z.object({
  name: z.string().min(1, "Enter your name"),
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "At least 8 characters").max(72, "At most 72 characters"),
});
type Form = z.infer<typeof schema>;

export function Register() {
  const navigate = useNavigate();
  const { register, handleSubmit, watch, setError, formState } = useForm<Form>({ resolver: zodResolver(schema) });
  const [registerCustomer, registerMutation] = useRegisterMutation();
  const password = watch("password") ?? "";

  async function onSubmit(values: Form) {
    try {
      const res = await registerCustomer(values).unwrap();
      navigate("/verify-email", { state: { email: res.email } });
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_TAKEN")
        setError("email", { message: "This email is already registered." });
    }
  }

  return (
    <AuthLayout>
      <div className="mb-6 min-[900px]:hidden"><Brand /></div>
      <h1 className="text-[26px] font-semibold text-ink">Create your account</h1>
      <p className="mb-6 mt-1.5 text-[14px] text-ink-2">For customers. Staff accounts are added by an admin.</p>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <TextField label="Full name" autoComplete="name" error={formState.errors.name?.message} {...register("name")} />
        <div>
          <TextField label="Email" type="email" autoComplete="email" error={formState.errors.email?.message} {...register("email")} />
          {formState.errors.email?.message === "This email is already registered." && (
            <Link to="/login" className="mt-1 inline-block text-[12.5px] font-medium text-ink underline underline-offset-2">Sign in instead</Link>
          )}
        </div>
        <div>
          <PasswordField label="Password" autoComplete="new-password" error={formState.errors.password?.message} {...register("password")} />
          <PasswordChecklist password={password} />
        </div>
        <Button type="submit" size="block" loading={registerMutation.isLoading}>
          {registerMutation.isLoading ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p className="mt-5 text-center text-[13.5px] text-ink-2">
        Already have an account? <Link to="/login" className="font-medium text-ink underline underline-offset-2">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
