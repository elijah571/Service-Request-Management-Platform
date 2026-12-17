import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { authApi } from "../../api/endpoints/auth";
import { ApiError } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { Modal } from "../../components/Modal";
import { PasswordField } from "../../components/form";
import { Button } from "../../components/Button";
import { Banner } from "../../components/Banner";

// Maps a delete-account failure to UI state. Pure, so it is unit-tested directly.
export function parseDeleteError(err: unknown): { activeCount?: number; fieldError?: string } {
  if (err instanceof ApiError && err.code === "HAS_ACTIVE_REQUESTS") {
    const count = (err.raw as { error?: { details?: { count?: number } } })?.error?.details?.count ?? 0;
    return { activeCount: count };
  }
  if (err instanceof ApiError && err.code === "INVALID_CURRENT_PASSWORD") {
    return { fieldError: "That password is incorrect." };
  }
  return {};
}

export function DeleteAccountDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const [activeCount, setActiveCount] = useState<number | null>(null);
  const [pending, setPending] = useState(false);

  async function confirm() {
    setPending(true);
    setFieldError(undefined);
    try {
      await authApi.deleteAccount({ password });
      setUser(null);
      navigate("/login?reason=deleted", { replace: true });
    } catch (err) {
      const parsed = parseDeleteError(err);
      if (parsed.activeCount !== undefined) setActiveCount(parsed.activeCount);
      if (parsed.fieldError) setFieldError(parsed.fieldError);
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Delete your account?" subtitle="This can't be undone."
      footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button variant="danger-solid" loading={pending} disabled={!password} onClick={confirm}>Delete account</Button></>}>
      <ul className="mb-4 space-y-1 text-[13.5px] text-ink-2">
        <li>You'll be signed out on every device.</li>
        <li>Your name and email will be removed.</li>
        <li>Your past requests stay on record without your details.</li>
      </ul>
      {activeCount !== null && (
        <div className="mb-4">
          <Banner tone="warning" action={<a href="/requests?status=OPEN,IN_PROGRESS,ON_HOLD,RESOLVED" className="text-[13px] underline">View open requests</a>}>
            You have {activeCount} open requests. Close or cancel them before deleting your account.
          </Banner>
        </div>
      )}
      <PasswordField label="Enter your password to confirm" value={password} onChange={(e) => setPassword(e.target.value)} error={fieldError} />
    </Modal>
  );
}
