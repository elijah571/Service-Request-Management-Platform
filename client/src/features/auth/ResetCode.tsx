import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { AuthLayout } from "./AuthLayout";
import { CodeInput } from "./CodeInput";
import { Button } from "../../components/Button";
import {
  useForgotPasswordMutation,
  useVerifyResetCodeMutation,
} from "../../api/rtkApi";
import { ApiError } from "../../api/client";
import { useToast } from "../../components/Toast";
import { useFlowEmail, useCountdown, formatCountdown } from "./useAuthFlow";

export function ResetCode() {
  const email = useFlowEmail("reset-email");
  const navigate = useNavigate();
  const toast = useToast();
  const { remaining, reset } = useCountdown(60);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [verifyResetCode] = useVerifyResetCodeMutation();
  const [forgotPassword] = useForgotPasswordMutation();

  if (!email) return <Navigate to="/forgot-password" replace />;

  async function submit(value: string) {
    setBusy(true);
    setError(undefined);
    try {
      const { resetToken } = await verifyResetCode({ email: email!, code: value }).unwrap();
      navigate("/reset-password", { state: { resetToken } });
    } catch (err) {
      if (err instanceof ApiError && err.code === "INVALID_CODE") setError("That code isn't right.");
      else setError("That code isn't right.");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    await forgotPassword({ email: email! }).unwrap().catch(() => {});
    reset();
    toast({ message: "We've sent a new code." });
  }

  return (
    <AuthLayout>
      <h1 className="text-[26px] font-semibold text-ink">Enter the code</h1>
      <p className="mb-6 mt-1.5 text-[14px] text-ink-2">
        If an account exists for <strong className="text-ink">{email}</strong>, we've sent a 6-digit code. It expires in 10 minutes.
      </p>
      <CodeInput value={code} onChange={setCode} onComplete={submit} error={error} disabled={busy} />
      <Button className="mt-5" size="block" loading={busy} onClick={() => submit(code)} disabled={code.length < 6}>
        {busy ? "Verifying…" : "Verify code"}
      </Button>
      <p className="mt-4 text-center text-[13px] text-ink-2">
        {remaining > 0 ? <>Resend in {formatCountdown(remaining)}</> : <button onClick={resend} className="font-medium text-ink underline underline-offset-2">Resend code</button>}
      </p>
      <p className="mt-2 text-center text-[13px]"><Link to="/login" className="text-ink-2 underline underline-offset-2">Back to sign in</Link></p>
    </AuthLayout>
  );
}
