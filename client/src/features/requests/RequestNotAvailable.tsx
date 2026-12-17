import { Link } from "react-router-dom";
import { PageHeader, PageBody } from "../../components/PageHeader";
import { EmptyState } from "../../components/EmptyState";
import { Button } from "../../components/Button";

export function RequestNotAvailable({ role }: { role: string }) {
  const label = role === "CUSTOMER" ? "Back to my requests" : role === "AGENT" ? "Back to assigned" : "Back to all requests";
  return (
    <>
      <PageHeader back={{ to: "/requests", label: "Requests" }} />
      <PageBody>
        <EmptyState
          title="This request isn't available"
          description="It doesn't exist, or it isn't shared with your account."
          action={<Link to="/requests"><Button variant="secondary">{label}</Button></Link>}
        />
      </PageBody>
    </>
  );
}
