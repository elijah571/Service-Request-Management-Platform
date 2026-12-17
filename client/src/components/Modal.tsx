import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Icon } from "./Icon";

export function Modal({
  open,
  onOpenChange,
  title,
  subtitle,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgba(21,48,42,0.38)] data-[state=open]:animate-in" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[480px] max-w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 rounded-[12px] bg-surface shadow-[0_24px_60px_rgba(21,48,42,0.28)] focus:outline-none">
          <div className="flex items-start justify-between px-[22px] pb-1.5 pt-[18px]">
            <div>
              <Dialog.Title className="text-[18px] font-semibold text-ink">{title}</Dialog.Title>
              {subtitle && <Dialog.Description className="mt-0.5 text-[13.5px] text-ink-2">{subtitle}</Dialog.Description>}
            </div>
            <Dialog.Close className="text-ink-3 hover:text-ink" aria-label="Close">
              <Icon name="x" size={20} />
            </Dialog.Close>
          </div>
          <div className="px-[22px] py-3.5">{children}</div>
          {footer && (
            <div className="flex items-center justify-end gap-2 border-t border-line-2 px-[22px] pb-[18px] pt-3.5">
              {footer}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
