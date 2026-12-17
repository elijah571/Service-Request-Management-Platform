import {
  forwardRef,
  useId,
  useState,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
  type SelectHTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { Icon } from "./Icon";

const CONTROL =
  "w-full rounded-[6px] border border-line bg-surface px-3 text-[14px] text-ink placeholder:text-ink-3 outline-none focus:border-ink";
const INVALID = "border-cancelled focus:border-cancelled shadow-[0_0_0_3px_#FBE9EE]";

function Label({ htmlFor, children, optional, right }: { htmlFor: string; children: ReactNode; optional?: boolean; right?: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-center justify-between">
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink">
        {children} {optional && <span className="font-normal text-ink-3">(optional)</span>}
      </label>
      {right}
    </div>
  );
}

function Help({ id, help, counter }: { id: string; help?: string; counter?: { value: number; max: number } }) {
  if (!help && !counter) return null;
  return (
    <div className="mt-1.5 flex items-start justify-between gap-2">
      <p id={id} className="text-[12.5px] text-ink-2">{help}</p>
      {counter && (
        <span className={cn("shrink-0 text-[12.5px] tabular-nums", counter.value > counter.max ? "text-cancelled-text" : "text-ink-2")}>
          {counter.value} / {counter.max}
        </span>
      )}
    </div>
  );
}

function ErrorMsg({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={id} className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-cancelled-text">
      <Icon name="triangle-alert" size={14} />
      {error}
    </p>
  );
}

interface Common {
  label?: string;
  help?: string;
  error?: string;
  optional?: boolean;
  counter?: { value: number; max: number };
  labelRight?: ReactNode;
}

export const TextField = forwardRef<HTMLInputElement, Common & InputHTMLAttributes<HTMLInputElement>>(
  function TextField({ label, help, error, optional, counter, labelRight, className, id, ...props }, ref) {
    const auto = useId();
    const fid = id ?? auto;
    const helpId = `${fid}-help`;
    const errId = `${fid}-err`;
    return (
      <div>
        {label && <Label htmlFor={fid} optional={optional} right={labelRight}>{label}</Label>}
        <input ref={ref} id={fid} aria-invalid={!!error} aria-describedby={error ? errId : help ? helpId : undefined}
          className={cn(CONTROL, "h-10", error && INVALID, className)} {...props} />
        {!error && <Help id={helpId} help={help} counter={counter} />}
        <ErrorMsg id={errId} error={error} />
        {error && counter && <Help id={helpId} counter={counter} />}
      </div>
    );
  },
);

export const TextareaField = forwardRef<HTMLTextAreaElement, Common & TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function TextareaField({ label, help, error, optional, counter, className, id, ...props }, ref) {
    const auto = useId();
    const fid = id ?? auto;
    const helpId = `${fid}-help`;
    const errId = `${fid}-err`;
    return (
      <div>
        {label && <Label htmlFor={fid} optional={optional}>{label}</Label>}
        <textarea ref={ref} id={fid} aria-invalid={!!error} aria-describedby={error ? errId : help ? helpId : undefined}
          className={cn(CONTROL, "min-h-24 py-2.5 leading-relaxed", error && INVALID, className)} {...props} />
        {!error ? <Help id={helpId} help={help} counter={counter} /> : <Help id={helpId} counter={counter} />}
        <ErrorMsg id={errId} error={error} />
      </div>
    );
  },
);

export const SelectField = forwardRef<HTMLSelectElement, Common & SelectHTMLAttributes<HTMLSelectElement>>(
  function SelectField({ label, help, error, optional, className, id, children, ...props }, ref) {
    const auto = useId();
    const fid = id ?? auto;
    const helpId = `${fid}-help`;
    const errId = `${fid}-err`;
    return (
      <div>
        {label && <Label htmlFor={fid} optional={optional}>{label}</Label>}
        <div className="relative">
          <select ref={ref} id={fid} aria-invalid={!!error} aria-describedby={error ? errId : help ? helpId : undefined}
            className={cn(CONTROL, "h-10 cursor-pointer appearance-none pr-9", error && INVALID, className)} {...props}>
            {children}
          </select>
          <Icon name="chevron-down" size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-3" />
        </div>
        {!error && <Help id={helpId} help={help} />}
        <ErrorMsg id={errId} error={error} />
      </div>
    );
  },
);

export const PasswordField = forwardRef<HTMLInputElement, Common & InputHTMLAttributes<HTMLInputElement>>(
  function PasswordField({ label, help, error, optional, labelRight, className, id, ...props }, ref) {
    const auto = useId();
    const fid = id ?? auto;
    const helpId = `${fid}-help`;
    const errId = `${fid}-err`;
    const [show, setShow] = useState(false);
    return (
      <div>
        {label && <Label htmlFor={fid} optional={optional} right={labelRight}>{label}</Label>}
        <div className="relative">
          <input ref={ref} id={fid} type={show ? "text" : "password"} aria-invalid={!!error}
            aria-describedby={error ? errId : help ? helpId : undefined}
            className={cn(CONTROL, "h-10 pr-14", error && INVALID, className)} {...props} />
          <button type="button" onClick={() => setShow((s) => !s)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[12.5px] font-medium text-ink-2 hover:text-ink">
            {show ? "Hide" : "Show"}
          </button>
        </div>
        {!error && <Help id={helpId} help={help} />}
        <ErrorMsg id={errId} error={error} />
      </div>
    );
  },
);
