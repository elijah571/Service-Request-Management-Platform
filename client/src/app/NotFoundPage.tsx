import { Link } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import { Button } from "../components/Button";

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper">
      <EmptyState
        title="Page not found"
        description="Check the address, or go back to your home page."
        action={<Link to="/"><Button>Go home</Button></Link>}
      />
    </div>
  );
}
