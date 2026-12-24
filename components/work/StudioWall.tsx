// Kitchen Labs salon wall (DESIGN.md §4 "04"): a gap-free 4/3/2-column grid of app frames. The first app is
// a 2x2 tile and the phone screen a 1x2 tile, so eight apps fill 12 cells at every column count; a set
// of another size needs new spans. Hover lifts a tile 6px, rings it in its accent, shows its tagline and dims the rest to 60%.
import type { CSSProperties } from "react";
import clsx from "clsx";
import ProjectFrame, { type ProjectCard } from "./ProjectFrame";
import { STATUS_LABEL } from "./labels";

export default function StudioWall({ apps }: { apps: ProjectCard[] }) {
  return (
    <ul
      data-testid="studio-wall"
      className="grid grid-flow-dense grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 [&:has(.st-tile:hover)_.st-tile:not(:hover)]:opacity-60 [&:has(.st-tile:focus-within)_.st-tile:not(:focus-within)]:opacity-60"
    >
      {apps.map((p, i) => {
        const tall = !!(p.cover?.w && p.cover.h && p.cover.h > p.cover.w);
        const big = i === 0;
        return (
          <li
            key={p.slug}
            data-testid="studio-tile"
            className={clsx(
              big ? "col-span-2 row-span-2 aspect-[16/10] md:aspect-auto" : tall ? "row-span-2" : "aspect-[16/10]",
              "st-tile group/tile relative rounded-[var(--r-frame)] ring-2 ring-transparent transition-[opacity,translate,box-shadow] duration-[420ms] hover:-translate-y-1.5 hover:ring-[var(--tile)] focus-within:-translate-y-1.5 focus-within:ring-[var(--tile)] motion-reduce:hover:translate-y-0",
            )}
            style={{ "--tile": p.accent } as CSSProperties}
          >
            <div className={clsx("absolute inset-0 [&>*]:h-full [&>*]:w-full", tall && "[&_img]:object-top")}>
              <ProjectFrame
                project={p}
                use={big || tall ? "cover" : "thumb"}
                sizes={big ? "(min-width: 1024px) 46vw, (min-width: 768px) 60vw, 92vw" : "(min-width: 1024px) 23vw, (min-width: 768px) 30vw, 46vw"}
              />
            </div>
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
            {p.status === "coming-soon" && (
              <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-[#141311]/80 px-2.5 py-1 text-[13px] font-semibold leading-[18px] text-[#F3F0E8] backdrop-blur-sm sm:right-3 sm:top-3">
                {STATUS_LABEL[p.status]}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
