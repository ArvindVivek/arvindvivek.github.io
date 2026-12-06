// 09 Tools: a row per group, brand tiles on the right (DESIGN.md §4).
// Every tool is the same 56px tile on a light plaque (so dark logos survive at night). Brand colors too pale for the
// plaque (JavaScript yellow) fill the tile instead and the glyph flips to readableOn(brand). No logo: a monogram.
import { Database } from "lucide-react";
import type { SkillGroupView } from "@/lib/content";
import { contrast, readableOn } from "@/lib/color";
import RoomHeader from "@/components/ui/RoomHeader";
import Reveal from "@/components/ui/Reveal";
import BrandIcon from "@/components/ui/BrandIcon";

const PLAQUE = "#FBFAF6";
const MIN_CONTRAST = 1.6; // same floor BrandIcon uses for "effectively invisible"
const SHIFT = "md:[&:has(~li:hover)]:-translate-x-1.5 md:[li:hover_~_&]:translate-x-1.5";

// SQL is a language, not a product: a neutral database glyph beats any vendor logo.
const GLYPHS: Record<string, typeof Database> = { SQL: Database };

/** Two-letter monogram from the name, ignoring any parenthetical ("AWS (CDK, ...)" gives "AW"). */
function monogram(name: string): string {
  const words = name.replace(/\(.*?\)/g, "").split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words.slice(0, 2).map((w) => w[0]).join("") : (words[0] ?? name).slice(0, 2);
  return letters.toUpperCase();
}

function Tile({ name, icon }: { name: string; icon: SkillGroupView["items"][number]["icon"] }) {
  const Glyph = GLYPHS[name];
  const hex = icon ? (icon.hex.startsWith("#") ? icon.hex : `#${icon.hex}`) : null;
  const pale = hex ? contrast(hex, PLAQUE) < MIN_CONTRAST : false;
  const on = hex ? readableOn(hex) : "";
  return (
    <li
      className={`group/tile flex w-[calc((100%-24px)/4)] flex-col items-center gap-2 transition-transform duration-[260ms] ease-[cubic-bezier(.16,1,.3,1)] md:w-[76px] ${SHIFT}`}
      style={hex ? { ["--brand" as string]: hex, ["--on" as string]: on } : undefined}
    >
      <span
        className={
          "grid size-14 place-items-center rounded-[14px] border border-line transition-[background-color,border-color,transform] duration-[160ms] group-hover/tile:-translate-y-0.5 " +
          (hex && pale ? "bg-[var(--brand)] border-transparent" : "bg-[#FBFAF6] group-hover/tile:border-ink-3")
        }
      >
        {Glyph ? (
          <Glyph size={26} strokeWidth={1.75} aria-hidden className="text-[#141311]" />
        ) : icon && hex ? (
          // mono + explicit color: BrandIcon's own night-time ink swap would turn dark logos pale on the light plaque.
          <span style={{ color: pale ? on : hex }} className="grid place-items-center">
            <BrandIcon path={icon.path} hex={hex} title={icon.title} size={26} mono />
          </span>
        ) : (
          <span aria-hidden className="text-[16px] font-bold leading-none tracking-[.02em] text-[#5B574E]">
            {monogram(name)}
          </span>
        )}
      </span>
      <span className="w-full break-words text-center text-[12px] leading-[14px] text-ink-2 group-hover/tile:text-ink">{name}</span>
    </li>
  );
}

export default function ToolsRoom({ groups }: { groups: SkillGroupView[] }) {
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  return (
    <section id="tools" aria-labelledby="tools-title" data-room="09" className="room">
      <div className="container-x">
        <RoomHeader id="tools" title="Tools" stat={`${total} tools, ${groups.length} groups`} />
        <div className="flex flex-col">
          {groups.map((g) => (
            <Reveal key={g.group}>
              {/* Same py-8 above and below every row so no row sits on its divider; only the first drops the top pad. */}
              <div role="group" aria-label={g.group} className="grid gap-5 border-b border-line py-8 first:pt-0 md:grid-cols-[200px_1fr] md:gap-10">
                <h3 className="label text-ink-3 md:pt-5">{g.group}</h3>
                <ul className="flex flex-wrap gap-x-2 gap-y-6 md:gap-x-3">
                  {g.items.map((it) => (
                    <Tile key={it.name} name={it.name} icon={it.icon} />
                  ))}
                </ul>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
