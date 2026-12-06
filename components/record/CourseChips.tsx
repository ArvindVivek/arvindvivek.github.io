"use client";
// Coursework chips: the first 14, then a "+N" chip that reveals the rest.
import { useId, useState } from "react";
import Chip from "@/components/ui/Chip";

const SHOWN = 14;

export default function CourseChips({ items }: { items: string[] }) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const extra = items.length - SHOWN;
  const list = open || extra <= 0 ? items : items.slice(0, SHOWN);
  return (
    <ul id={uid} className="flex flex-wrap gap-2" aria-label="Coursework">
      {list.map((c) => (
        <li key={c}>
          <Chip>{c}</Chip>
        </li>
      ))}
      {extra > 0 && (
        <li>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={uid}
            data-cursor="link"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex h-8 items-center rounded-full border border-ink/80 px-3 font-mono text-[12px] leading-4 tracking-[.04em] transition-colors hover:bg-ink hover:text-wall"
          >
            {open ? "Show fewer" : `+${extra}`}
          </button>
        </li>
      )}
    </ul>
  );
}
