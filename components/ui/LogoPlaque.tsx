// Logo on a light plaque (#FBFAF6 in both light states) so official colors stay true at night.
// No logo: an initials monogram on the same plaque.
import clsx from "clsx";

export interface LogoPlaqueProps {
  /** Logo path (e.g. "/media/logos/cisco.svg") or null for a monogram. */
  src: string | null;
  /** Organization name: alt text and monogram source. */
  name: string;
  size?: "sm" | "md" | "lg";
  /** square (default) or wide (2:1, for wordmarks). */
  shape?: "square" | "wide";
  className?: string;
}

const SIZES = { sm: 40, md: 64, lg: 96 } as const;

export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w && !/^(of|the|and|at|for|in)$/i.test(w));
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}

export default function LogoPlaque({ src, name, size = "md", shape = "square", className }: LogoPlaqueProps) {
  const h = SIZES[size];
  const w = shape === "wide" ? h * 2 : h;
  return (
    <span
      className={clsx(
        "inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#E4DFD3] bg-[#FBFAF6] shadow-[0_1px_0_rgb(20_19_17/.06),0_8px_18px_-12px_rgb(20_19_17/.4)]",
        "in-data-[lights=off]:border-transparent in-data-[lights=off]:bg-[#E6E0D3] in-data-[lights=off]:shadow-[0_0_0_1px_rgb(255_255_255/.04)]",
        size === "sm" ? "rounded-[8px]" : "rounded-[12px]",
        className,
      )}
      style={{ width: w, height: h, padding: Math.round(h * 0.16) }}
    >
      {src ? (
        // Plain <img>: static export, logos are small and fixed-size.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={name} width={w} height={h} loading="lazy" decoding="async" className="h-full min-h-0 w-full min-w-0 object-contain" />
      ) : (
        <span
          role="img"
          aria-label={name}
          className="font-extrabold leading-none tracking-[-.02em] text-[#141311]"
          style={{ fontSize: Math.round(h * 0.36), fontVariationSettings: '"wdth" 80' }}
        >
          {initials(name)}
        </span>
      )}
    </span>
  );
}
