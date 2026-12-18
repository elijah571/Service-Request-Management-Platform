import { useState } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import type { ServiceRequestDetail, StaffMember } from "../../api/types";
import { Panel, PanelBody } from "../../components/Panel";
import { Button } from "../../components/Button";
import { Avatar } from "../../components/Avatar";
import { Icon } from "../../components/Icon";
import { firstName } from "../../lib/format";

export function AssignPanel({
  request,
  staff,
  currentUserId,
  onAssign,
  pending,
  error,
}: {
  request: ServiceRequestDetail;
  staff: StaffMember[];
  currentUserId: string;
  onAssign: (assigneeId: string | null) => void;
  pending: boolean;
  error?: string;
}) {
  const [picked, setPicked] = useState<string | null>(request.assignee?.id ?? null);
  const agents = staff.filter((s) => s.role === "AGENT").sort((a, b) => a.pendingCount - b.pendingCount);
  const admins = staff.filter((s) => s.role === "ADMIN");
  const pickedName = picked ? staff.find((s) => s.id === picked)?.name ?? "Unassigned" : "Unassigned";
  const changed = (request.assignee?.id ?? null) !== picked;

  return (
    <Panel>
      <PanelBody>
        <h2 className="text-[15px] font-semibold text-ink">Assignment</h2>
        <label className="mb-1.5 mt-3 block text-[13px] font-medium text-ink">Assign to</label>
        <div className="flex items-center gap-2">
          <Menu.Root>
            <Menu.Trigger asChild>
              <button className="flex h-10 flex-1 items-center justify-between rounded-md border border-line bg-surface px-3 text-[13.5px]">
                <span className="flex items-center gap-2">
                  {picked ? <Avatar name={pickedName} size="sm" /> : null}
                  {pickedName}
                </span>
                <Icon name="chevron-down" size={16} className="text-ink-3" />
              </button>
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content align="start" sideOffset={6} className="z-50 max-h-80 w-[min(320px,calc(100vw-32px))] overflow-auto rounded-[9px] border border-line bg-surface p-1.5 shadow-[0_14px_32px_rgba(21,48,42,0.16)]">
                <MenuRow label="Unassigned" onSelect={() => setPicked(null)} selected={picked === null} />
                <div className="px-2.5 pb-1 pt-2 text-[12px] text-ink-3">Agents, fewest pending first</div>
                {agents.map((a) => (
                  <MenuRow key={a.id} label={a.name} meta={`${a.pendingCount} pending`} onSelect={() => setPicked(a.id)} selected={picked === a.id} />
                ))}
                <div className="px-2.5 pb-1 pt-2 text-[12px] text-ink-3">Admins</div>
                {admins.map((a) => (
                  <MenuRow key={a.id} label={a.id === currentUserId ? `${a.name} (you)` : a.name} meta={`${a.pendingCount} pending`} onSelect={() => setPicked(a.id)} selected={picked === a.id} />
                ))}
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
          <Button loading={pending} disabled={!changed} onClick={() => onAssign(picked)}>Assign</Button>
        </div>
        {request.assignee && changed && (
          <p className="mt-2 text-[12.5px] text-ink-2">{firstName(request.assignee.name)} ({request.assignee.name}) will no longer see this request.</p>
        )}
        {error && <p className="mt-2 text-[12.5px] text-cancelled-text">{error}</p>}
      </PanelBody>
    </Panel>
  );
}

function MenuRow({ label, meta, onSelect, selected }: { label: string; meta?: string; onSelect: () => void; selected: boolean }) {
  return (
    <Menu.Item onSelect={onSelect} className="flex cursor-pointer items-center justify-between gap-6 rounded-md px-2.5 py-2 text-[13.5px] text-ink outline-none data-[highlighted]:bg-paper">
      <span className="flex items-center gap-2"><Avatar name={label} size="sm" />{label}</span>
      <span className="flex items-center gap-2 text-[12px] text-ink-2">{meta}{selected && <Icon name="check" size={14} />}</span>
    </Menu.Item>
  );
}
