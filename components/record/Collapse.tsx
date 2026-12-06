"use client";
// Height-animating disclosure region (grid-rows 0fr -> 1fr). Collapsed content is `inert`, so it
// can't be tabbed to or read while hidden. Reduced motion: instant.
import clsx from "clsx";
import type { ReactNode } from "react";

export interface CollapseProps {
  open: boolean;
  /** Matches the trigger's aria-controls. */
  id: string;
  /** Id of the trigger button, so the region is named. */
  labelledBy: string;
  children: ReactNode;
  className?: string;
}

export default function Collapse({ open, id, labelledBy, children, className }: CollapseProps) {
  return (
    <div
      id={id}
      role="region"
      aria-labelledby={labelledBy}
      inert={!open}
      className={clsx(
        "grid transition-[grid-template-rows] duration-[420ms] ease-[var(--ease-out)] motion-reduce:transition-none",
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        className,
      )}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

/** Accent-tick bullet list shared by the stack panels and ledger rows. */
export function Highlights({ items, accent, className }: { items: string[]; accent: string; className?: string }) {
  if (!items.length) return null;
  return (
    <ul className={clsx("space-y-3", className)}>
      {items.map((h) => (
        <li key={h} className="flex gap-3 text-ink-2">
          {/* The hairline keeps near-black accents (Diploy) visible on the night wall. */}
          <span
            aria-hidden
            className="mt-[.8em] h-[3px] w-3 shrink-0 rounded-full shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_22%,transparent)]"
            style={{ background: accent }}
          />
          <span>{h}</span>
        </li>
      ))}
    </ul>
  );
}
