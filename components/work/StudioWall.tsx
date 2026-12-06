"use client";
// Kitchen Labs salon wall (DESIGN.md §4 "04"): category chips over a 5/3/2-column masonry of app
// frames at their natural ratio. Filtering animates with motion `layout` (instant under reduced
// motion). Hover lifts a tile 6px, rings it in its accent, shows its tagline and dims the rest to 60%.
import { useState, type CSSProperties } from "react";
import { motion } from "motion/react";
import FilterChips from "@/components/ui/FilterChips";
import { useReducedMotion } from "@/lib/env";
import ProjectFrame, { type ProjectCard } from "./ProjectFrame";

export interface StudioWallProps {
  apps: ProjectCard[];
  categories: { key: string; name: string; blurb: string }[];
  categoriesUsable: boolean;
}

const ALL = "all";

export default function StudioWall({ apps, categories, categoriesUsable }: StudioWallProps) {
  const [cat, setCat] = useState(ALL);
  const reduced = useReducedMotion();
  const [filtered, setFiltered] = useState(false); // tiles fade in only once the reader has filtered
  const shown = cat === ALL ? apps : apps.filter((a) => a.studioCategory === cat);
  const active = categories.find((c) => c.key === cat);
  const options = [
    { value: ALL, label: "All", count: apps.length },
    ...categories
      .map((c) => ({ value: c.key, label: c.name, count: apps.filter((a) => a.studioCategory === c.key).length }))
      .filter((o) => o.count > 0),
  ];

  return (
    <div>
      {categoriesUsable && (
        <div className="mb-8">
          <FilterChips
            label="Filter Kitchen Labs apps by category"
            options={options}
            value={cat}
            onChange={(v) => {
              setFiltered(true);
              setCat(v);
            }}
          />
          <p className="mt-4 min-h-[26px] text-ink-2" aria-live="polite">
            {active ? active.blurb : ""}
          </p>
        </div>
      )}
      <ul
        data-testid="studio-wall"
        className="columns-2 gap-3 sm:gap-4 md:columns-3 lg:columns-5 [&:has(.st-tile:hover)_.st-tile:not(:hover)]:opacity-60 [&:has(.st-tile:focus-within)_.st-tile:not(:focus-within)]:opacity-60"
      >
        {shown.map((p) => (
          <motion.li
            key={p.slug}
            layout={reduced ? false : "position"}
            initial={filtered && !reduced ? { opacity: 0, scale: 0.96 } : false}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 22 }}
            data-testid="studio-tile"
            className="st-tile group/tile relative mb-3 break-inside-avoid rounded-[var(--r-frame)] ring-2 ring-transparent transition-[opacity,translate,box-shadow] duration-[420ms] hover:-translate-y-1.5 hover:ring-[var(--tile)] focus-within:-translate-y-1.5 focus-within:ring-[var(--tile)] sm:mb-4 motion-reduce:hover:translate-y-0"
            style={{ "--tile": p.accent } as CSSProperties}
          >
            <ProjectFrame project={p} ratio="auto" sizes="(min-width: 1024px) 18vw, (min-width: 768px) 30vw, 46vw" />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 flex flex-col justify-end overflow-hidden rounded-[var(--r-frame)] p-2.5 sm:p-3"
            >
              <div className="absolute inset-x-0 bottom-0 h-2/3 bg-[linear-gradient(to_top,rgb(11_10_9/.85),transparent)] opacity-0 transition-opacity duration-[420ms] group-hover/tile:opacity-100 group-focus-within/tile:opacity-100" />
              <p className="relative mb-0 max-h-0 overflow-hidden text-[13px] leading-[18px] text-[#F3F0E8] opacity-0 transition-[opacity,max-height,margin] duration-[420ms] group-hover/tile:mb-2 group-hover/tile:max-h-24 group-hover/tile:opacity-100 group-focus-within/tile:mb-2 group-focus-within/tile:max-h-24 group-focus-within/tile:opacity-100">
                {p.tagline}
              </p>
              <span className="relative inline-flex max-w-full items-center gap-2 self-start rounded-full bg-[#141311]/80 px-2.5 py-1 text-[13px] font-semibold leading-[18px] text-[#F3F0E8] backdrop-blur-sm">
                <span className="size-2 shrink-0 rounded-full" style={{ background: p.accent }} />
                <span className="truncate">{p.name}</span>
              </span>
            </div>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
