// Pill label (stack items, tags). Server-safe; for selectable filters use FilterChips.
import clsx from "clsx";
import type { ReactNode } from "react";

export interface ChipProps {
  children: ReactNode;
  /** Solid ink fill instead of the hairline outline. */
  active?: boolean;
  /** Optional accent dot before the text (accent is never a text color). */
  accent?: string;
  /** Optional leading icon (lucide or BrandIcon), 14-16px. */
  icon?: ReactNode;
  className?: string;
}

export default function Chip({ children, active, accent, icon, className }: ChipProps) {
  return (
    <span
      className={clsx(
        "inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-full border px-3 font-mono text-[12px] leading-4 tracking-[.04em]",
        active ? "border-ink bg-ink text-wall" : "border-line bg-wall-2 text-ink-2",
        className,
      )}
    >
      {accent && <span aria-hidden className="size-1.5 rounded-full" style={{ background: accent }} />}
      {icon}
      {children}
    </span>
  );
}
