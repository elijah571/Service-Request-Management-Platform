import { useState } from "react";
import type { Role, RequestStatus, ServiceRequestDetail } from "../../api/types";
import { allowedActions, ACTIONS, type ActionDef } from "../../lib/transitions";
import { Panel, PanelBody } from "../../components/Panel";
import { Button } from "../../components/Button";
import { Modal } from "../../components/Modal";
import { TextareaField } from "../../components/form";
import { Icon } from "../../components/Icon";
import { firstName } from "../../lib/format";
import { cn } from "../../lib/cn";

export function StatusChangePanel({
  request,
  role,
  onChangeStatus,
  pending,
}: {
  request: ServiceRequestDetail;
  role: Role;
  onChangeStatus: (status: RequestStatus, note?: string) => void;
  pending: boolean;
}) {
  const all = allowedActions(role, request.status);
  const chips = all.filter((a) => a.key !== "CANCEL");
  const canCancel = all.some((a) => a.key === "CANCEL");
  const [selected, setSelected] = useState<ActionDef | null>(chips[0] ?? null);
  const [note, setNote] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);

  if (chips.length === 0 && !canCancel) return null;

  return (
    <Panel>
      <PanelBody>
        <h2 className="text-[15px] font-semibold text-ink">Update status</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {chips.map((a) => (
            <button key={a.key} onClick={() => setSelected(a)}
              className={cn("flex h-[38px] items-center gap-2 rounded-md border px-3 text-[13.5px]", selected?.key === a.key ? "border-ink shadow-[inset_0_0_0_1px_var(--color-ink)]" : "border-line text-ink-2")}>
              <Icon name={a.icon} size={16} /> {a.label}
            </button>
          ))}
        </div>

        <div className="mt-4">
          <TextareaField label="Note for the customer" optional rows={3} value={note} onChange={(e) => setNote(e.target.value)}
            help={`${firstName(request.customer.name)} will see this note in the request's activity.`} />
        </div>

        <div className="mt-4 flex items-center gap-3">
          <Button disabled={!selected} loading={pending} onClick={() => selected && onChangeStatus(selected.status, note || undefined)}>
            {selected?.label ?? "Update"}
          </Button>
          <Button variant="ghost" onClick={() => { setNote(""); setSelected(chips[0] ?? null); }}>Discard</Button>
          {canCancel && (
            <Button variant="danger" className="ml-auto" onClick={() => setCancelOpen(true)}>Cancel request</Button>
          )}
        </div>
      </PanelBody>

      <CancelDialog open={cancelOpen} onOpenChange={setCancelOpen} pending={pending}
        onConfirm={(reason) => { setCancelOpen(false); onChangeStatus(ACTIONS.CANCEL.status, reason); }} />
    </Panel>
  );
}

function CancelDialog({ open, onOpenChange, onConfirm, pending }: {
  open: boolean; onOpenChange: (o: boolean) => void; onConfirm: (reason: string) => void; pending: boolean;
}) {
  const [reason, setReason] = useState("");
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Cancel this request?"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Keep request</Button>
          <Button variant="danger-solid" loading={pending} disabled={!reason.trim()} onClick={() => onConfirm(reason)}>Cancel request</Button>
        </>
      }>
      <TextareaField label="Reason" rows={3} help="Shown to the customer." value={reason} onChange={(e) => setReason(e.target.value)} />
    </Modal>
  );
}
