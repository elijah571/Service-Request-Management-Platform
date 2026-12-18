import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { AuthLayout } from "./AuthLayout";
import { CodeInput } from "./CodeInput";
import { Button } from "../../components/Button";
import { Banner } from "../../components/Banner";
import {
  useResendVerificationEmailMutation,
  useVerifyEmailMutation,
} from "../../api/rtkApi";
import { isApiError } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { useToast } from "../../components/Toast";
import { homePathFor } from "../../app/home";
import { useFlowEmail, useCountdown, formatCountdown } from "./useAuthFlow";
import { firstName } from "../../lib/format";

export function VerifyEmail() {
  const email = useFlowEmail("verify-email");
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { remaining, reset } = useCountdown(60);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [verifyEmail] = useVerifyEmailMutation();
  const [resendVerificationEmail] = useResendVerificationEmailMutation();

  if (!email) return <Navigate to="/register" replace />;

  async function submit(value: string) {
    setBusy(true);
    setError(undefined);
    try {
      const user = await verifyEmail({ email: email!, code: value }).unwrap();
      setUser(user);
      toast({ message: `Email verified. Welcome, ${firstName(user.name)}.` });
      navigate(homePathFor(user.role), { replace: true });
    } catch (err) {
      if (isApiError(err) && err.code === "INVALID_CODE") {
        const attemptsLeft =
          err.details &&
          "attemptsLeft" in err.details &&
          typeof err.details.attemptsLeft === "number"
            ? err.details.attemptsLeft
            : 0;
        setError(`That code isn't right. ${attemptsLeft} attempts left.`);
      } else if (isApiError(err) && err.code === "CODE_EXPIRED") setError("This code has expired. Send a new one.");
      else setError("That code isn't right.");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    await resendVerificationEmail({ email: email! });
    reset();
    toast({ message: "We've sent a new code." });
  }

  return (
    <AuthLayout>
      <h1 className="text-[26px] font-semibold text-ink">Check your email</h1>
      <p className="mb-6 mt-1.5 text-[14px] text-ink-2">
        We sent a 6-digit code to <strong className="text-ink">{email}</strong>. It expires in 10 minutes.
      </p>

      <div className="mb-4"><Banner tone="info">Enter the code to verify your email.</Banner></div>

      <CodeInput value={code} onChange={setCode} onComplete={submit} error={error} disabled={busy} />

      <Button className="mt-5" size="block" loading={busy} onClick={() => submit(code)} disabled={code.length < 6}>
        {busy ? "Verifying…" : "Verify email"}
      </Button>

      <p className="mt-4 text-center text-[13px] text-ink-2">
        {remaining > 0 ? (
          <>Didn't get it? Resend in {formatCountdown(remaining)}</>
        ) : (
          <button onClick={resend} className="font-medium text-ink underline underline-offset-2">Resend code</button>
        )}
      </p>
      <p className="mt-2 text-center text-[13px]">
        <Link to="/register" className="text-ink-2 underline underline-offset-2">Use a different email</Link>
      </p>
    </AuthLayout>
  );
}
