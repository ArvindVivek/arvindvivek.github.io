// One tool: a 56px tile with the brand glyph. On hover the tile fills with the brand color and the glyph flips
// to readableOn(brand); neighbors in the row slide 6px away. Pure CSS, so it stays a server component.
// icon null: a text chip instead.
import { readableOn } from "@/lib/color";
import BrandIcon from "@/components/ui/BrandIcon";
import type { Icon } from "@/lib/content";

const SHIFT = "md:[&:has(~li:hover)]:-translate-x-1.5 md:[li:hover_~_&]:translate-x-1.5";

export default function IconTile({ name, icon }: { name: string; icon: Icon | null }) {
  if (!icon) {
    return (
      <li className={`flex min-h-14 items-center transition-transform duration-[260ms] ${SHIFT}`}>
        <span className="inline-flex min-h-9 max-w-[260px] items-center rounded-full border border-line bg-wall-2 px-4 py-1.5 text-[13px] leading-[17px] text-ink-2">
          {name}
        </span>
      </li>
    );
  }
  const hex = icon.hex.startsWith("#") ? icon.hex : `#${icon.hex}`;
  return (
    <li
      className={`group/tile flex w-[calc((100%-24px)/4)] flex-col items-center gap-2 transition-transform duration-[260ms] ease-[cubic-bezier(.16,1,.3,1)] md:w-[76px] ${SHIFT}`}
      style={{ ["--brand" as string]: hex, ["--on" as string]: readableOn(hex) }}
    >
      <span className="grid size-14 place-items-center rounded-[14px] border border-line bg-wall-2 transition-[background-color,border-color,transform] duration-[160ms] group-hover/tile:-translate-y-0.5 group-hover/tile:border-[var(--brand)] group-hover/tile:bg-[var(--brand)]">
        <BrandIcon path={icon.path} hex={hex} title={icon.title} size={26} className="transition-[fill] duration-[160ms] group-hover/tile:fill-[var(--on)]" />
      </span>
      <span className="w-full break-words text-center text-[12px] leading-[14px] text-ink-2 group-hover/tile:text-ink">{name}</span>
    </li>
  );
}
