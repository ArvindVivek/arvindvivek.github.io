"use client";
// Single-choice filter row: buttons with aria-pressed and a sliding ink pill behind the active one.
// Arrow keys move between options. Controlled (value + onChange) or uncontrolled (defaultValue).
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { motion } from "motion/react";
import clsx from "clsx";

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

export interface FilterChipsProps {
  options: FilterOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Accessible group name, e.g. "Filter projects by kind". */
  label: string;
  className?: string;
}

export default function FilterChips({ options, value, defaultValue, onChange, label, className }: FilterChipsProps) {
  const [inner, setInner] = useState(defaultValue ?? options[0]?.value ?? "");
  const active = value ?? inner;
  const pillId = useId();
  const row = useRef<HTMLDivElement>(null);

  const pick = (v: string) => {
    setInner(v);
    onChange?.(v);
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + options.length) % options.length;
    row.current?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
  };

  return (
    // Under 768px: one swipeable row (snap, no scrollbar, right-edge fade) contained by the parent; wraps from md up.
    <div
      ref={row}
      role="group"
      aria-label={label}
      className={clsx(
        "flex max-w-full gap-2 overflow-x-auto overscroll-x-contain snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        "max-md:[mask-image:linear-gradient(to_right,black_calc(100%-32px),transparent)] max-md:pr-8",
        "md:flex-wrap md:overflow-visible",
        className,
      )}
    >
      {options.map((o, i) => {
        const on = o.value === active;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            data-cursor="link"
            onClick={() => pick(o.value)}
            onKeyDown={(e) => onKey(e, i)}
            className={clsx(
              "relative inline-flex h-9 shrink-0 snap-start items-center whitespace-nowrap gap-2 rounded-full border px-4 font-mono text-[12px] uppercase leading-4 tracking-[.08em] transition-colors duration-[160ms]",
              on ? "border-ink text-wall" : "border-line text-ink-2 hover:border-ink hover:text-ink",
            )}
          >
            {on && (
              <motion.span
                layoutId={pillId}
                aria-hidden
                className="absolute inset-0 -z-0 rounded-full bg-ink"
                transition={{ type: "spring", stiffness: 260, damping: 22 }}
              />
            )}
            <span className="relative">{o.label}</span>
            {o.count !== undefined && (
              <span className={clsx("relative tabular-nums", on ? "text-wall/70" : "text-ink-3")}>{o.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
