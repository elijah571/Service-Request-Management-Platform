import type { Category } from "../api/types";
import { CATEGORY_META } from "../lib/status";
import { Icon } from "./Icon";

export function CategoryLabel({ category }: { category: Category }) {
  const { label, icon } = CATEGORY_META[category] ?? { label: category, icon: "circle-help" };
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-2">
      <Icon name={icon} size={15} />
      {label}
    </span>
  );
}
