import { Icon } from "../../components/Icon";

interface Rule {
  label: string;
  met: boolean;
}

export function PasswordChecklist({
  password,
  confirm,
  showMatch = false,
}: {
  password: string;
  confirm?: string;
  showMatch?: boolean;
}) {
  const rules: Rule[] = [
    { label: "At least 8 characters", met: password.length >= 8 },
  ];
  if (showMatch) {
    rules.push({ label: "Matches the confirmation", met: !!password && password === confirm });
  }
  return (
    <ul className="mt-2 space-y-1">
      {rules.map((r) => (
        <li key={r.label} className="flex items-center gap-2 text-[12.5px]">
          {r.met ? (
            <span style={{ color: "var(--color-resolved)" }}>
              <Icon name="check" size={14} />
            </span>
          ) : (
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-ink-3" />
          )}
          <span className={r.met ? "text-ink" : "text-ink-2"}>{r.label}</span>
        </li>
      ))}
    </ul>
  );
}
