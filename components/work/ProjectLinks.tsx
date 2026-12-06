// Outbound project links with an icon per Link.kind. Server-safe: brand glyphs (GitHub, Devpost)
// arrive as data from lib/content getBrand, so simple-icons never ships to the client.
import clsx from "clsx";
import { BadgeCheck, ExternalLink, FileText, Globe, Play, Smartphone, type LucideIcon } from "lucide-react";
import type { Link, LinkKind } from "@/lib/content-types";
import type { Icon } from "@/lib/content";

export type Brands = { github: Icon | null; devpost: Icon | null };

const LUCIDE: Partial<Record<LinkKind, LucideIcon>> = {
  live: Globe,
  video: Play,
  appstore: Smartphone,
  article: FileText,
  credential: BadgeCheck,
  other: ExternalLink,
};

function kindOf(l: Link): LinkKind {
  // Some videos are filed as "other"; give them the play icon.
  if (l.kind === "other" && /youtube\.com|youtu\.be|vimeo\.com|loom\.com/i.test(l.href)) return "video";
  return l.kind;
}

/** Inline brand glyph or lucide icon for a link kind, sized in px, colored by currentColor. */
export function LinkGlyph({ kind, brands, size = 18 }: { kind: LinkKind; brands: Brands; size?: number }) {
  const brand = kind === "repo" ? brands.github : kind === "devpost" ? brands.devpost : null;
  if (brand) {
    return (
      <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} className="shrink-0 fill-current">
        <path d={brand.path} />
      </svg>
    );
  }
  const Lucide = LUCIDE[kind] ?? (kind === "repo" ? FileText : ExternalLink);
  return <Lucide aria-hidden size={size} strokeWidth={1.75} className="shrink-0" />;
}

export const EXTERNAL = { target: "_blank", rel: "noopener noreferrer" } as const;

export interface ProjectLinksProps {
  links: Link[];
  brands: Brands;
  /** Used in icon-only accessible names, e.g. "Source for Mango". */
  name: string;
  /** icons: round icon buttons; buttons: labeled pills. */
  variant?: "icons" | "buttons";
  className?: string;
}

export default function ProjectLinks({ links, brands, name, variant = "buttons", className }: ProjectLinksProps) {
  if (!links.length) return null;
  return (
    <ul className={clsx("flex flex-wrap", variant === "icons" ? "gap-2" : "gap-3", className)}>
      {links.map((l) => (
        <li key={l.href + l.label}>
          <a
            href={l.href}
            {...EXTERNAL}
            data-cursor="link"
            aria-label={variant === "icons" ? `${l.label} for ${name} (opens in a new tab)` : undefined}
            title={variant === "icons" ? l.label : undefined}
            className={clsx(
              "inline-flex items-center justify-center rounded-full border border-line text-ink transition-colors duration-[160ms] hover:border-ink hover:bg-ink hover:text-wall",
              variant === "icons" ? "size-11" : "h-11 gap-2 px-5 text-[15px] font-semibold",
            )}
          >
            <LinkGlyph kind={kindOf(l)} brands={brands} size={variant === "icons" ? 18 : 17} />
            {variant === "buttons" && <span>{l.label}</span>}
            {variant === "buttons" && <span className="sr-only"> (opens in a new tab)</span>}
          </a>
        </li>
      ))}
    </ul>
  );
}
