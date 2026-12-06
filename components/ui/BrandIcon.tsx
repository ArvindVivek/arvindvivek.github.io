// A simple-icons glyph from server data (lib/content getBrand), so simple-icons never ships to the client.
// Brand colors that would vanish on the wall (near-black at night, near-white by day) fall back to ink.
import clsx from "clsx";
import { contrast } from "@/lib/color";

export interface BrandIconProps {
  path: string;
  /** Brand color without "#", as simple-icons gives it. */
  hex: string;
  title: string;
  size?: number;
  /** Use the current text color instead of the brand color. */
  mono?: boolean;
  className?: string;
}

const MIN_CONTRAST = 1.6; // below this the glyph is effectively invisible on the wall

export default function BrandIcon({ path, hex, title, size = 20, mono, className }: BrandIconProps) {
  const color = `#${hex.replace(/^#/, "")}`;
  const lostAtNight = contrast(color, "#0B0A09") < MIN_CONTRAST;
  const lostByDay = contrast(color, "#F3F0E8") < MIN_CONTRAST;
  return (
    <svg
      role="img"
      aria-label={title}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={clsx(
        "shrink-0",
        mono
          ? "fill-current"
          : lostByDay
            ? "fill-ink in-data-[lights=off]:fill-[var(--brand)]"
            : lostAtNight
              ? "fill-[var(--brand)] in-data-[lights=off]:fill-ink"
              : "fill-[var(--brand)]",
        className,
      )}
      style={{ ["--brand" as string]: color }}
    >
      <path d={path} />
    </svg>
  );
}
