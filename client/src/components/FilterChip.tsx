import * as Menu from "@radix-ui/react-dropdown-menu";
import { Icon } from "./Icon";
import { cn } from "../lib/cn";

export interface ChipOption {
  value: string;
  label: string;
  meta?: string;
}

const CONTENT = "z-50 min-w-48 rounded-[9px] border border-line bg-surface p-1.5 shadow-[0_14px_32px_rgba(21,48,42,0.16)]";
const ITEM = "flex cursor-pointer items-center justify-between gap-6 rounded-md px-2.5 py-2 text-[13.5px] text-ink outline-none data-[highlighted]:bg-paper";

export function FilterChip({
  label,
  summary,
  options,
  selected,
  multi,
  onChange,
}: {
  label: string;
  summary: string;
  options: ChipOption[];
  selected: string[];
  multi?: boolean;
  onChange: (values: string[]) => void;
}) {
  const active = selected.length > 0;
  function toggle(value: string) {
    if (multi) {
      onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);
    } else {
      onChange(selected[0] === value ? [] : [value]);
    }
  }
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <button className={cn(
          "flex h-[34px] items-center gap-1.5 rounded-[6px] border px-[11px] text-[13px]",
          active ? "border-ink shadow-[inset_0_0_0_1px_var(--color-ink)]" : "border-line",
        )}>
          <span className="text-ink-2">{label}:</span>
          <span className="font-medium text-ink">{summary}</span>
          <Icon name="chevron-down" size={14} className="text-ink-3" />
        </button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="start" sideOffset={6} className={CONTENT}>
          {options.map((o) => {
            const checked = selected.includes(o.value);
            return multi ? (
              <Menu.CheckboxItem key={o.value} checked={checked} onSelect={(e) => { e.preventDefault(); toggle(o.value); }} className={ITEM}>
                <span className="flex items-center gap-2">
                  <span className={cn("flex h-4 w-4 items-center justify-center rounded border", checked ? "border-ink bg-ink text-white" : "border-line")}>
                    {checked && <Icon name="check" size={12} />}
                  </span>
                  {o.label}
                </span>
                {o.meta && <span className="text-[12px] text-ink-2">{o.meta}</span>}
              </Menu.CheckboxItem>
            ) : (
              <Menu.Item key={o.value} onSelect={() => toggle(o.value)} className={ITEM}>
                <span>{o.label}</span>
                {(checked || o.meta) && <span className="text-[12px] text-ink-2">{checked ? <Icon name="check" size={14} /> : o.meta}</span>}
              </Menu.Item>
            );
          })}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
