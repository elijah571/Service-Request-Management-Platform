import { Spinner } from "../components/Icon";

export function LoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center text-ink-3">
      <Spinner size={28} />
    </div>
  );
}
