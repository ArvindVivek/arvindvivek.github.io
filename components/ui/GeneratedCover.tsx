// Cover art for work without a screenshot (DESIGN.md §3): an accent poster with the name in display type.
import clsx from "clsx";
import {
  Building2, ChefHat, FlaskConical, GitBranch, GraduationCap, Package, Sparkles, Sprout, Trophy, type LucideIcon,
} from "lucide-react";
import { readableOn, tint } from "@/lib/color";

export interface GeneratedCoverProps {
  name: string;
  accent: string;
  /** Plain kind label from lib/content (e.g. "Kitchen Labs apps"); picks the icon too. */
  kindLabel?: string;
  /** Matches Frame ratios; "auto" fills the parent box. */
  ratio?: "16/10" | "4/5" | "auto";
  className?: string;
}

const KIND_ICONS: Record<string, LucideIcon> = {
  Companies: Building2,
  Products: Package,
  "Hackathon builds": Trophy,
  "Kitchen Labs apps": ChefHat,
  Research: FlaskConical,
  "Open source": GitBranch,
  School: GraduationCap,
  "Early work": Sprout,
};

// Shorter names get bigger type; sizes are in container-inline units so the poster scales with its frame.
function nameSize(name: string): string {
  const n = name.length;
  if (n <= 7) return "text-[clamp(22px,17cqi,140px)]";
  if (n <= 12) return "text-[clamp(20px,12.5cqi,120px)]";
  if (n <= 20) return "text-[clamp(18px,10cqi,96px)]";
  return "text-[clamp(16px,8cqi,80px)]";
}

export default function GeneratedCover({ name, accent, kindLabel, ratio = "16/10", className }: GeneratedCoverProps) {
  const ink = readableOn(accent);
  const dark = ink === "#fff";
  // Shade away from the text color so contrast only grows across the gradient.
  const far = tint(accent, dark ? -28 : 22);
  const Icon = (kindLabel && KIND_ICONS[kindLabel]) || Sparkles;

  return (
    <div
      role="img"
      aria-label={kindLabel ? `${name}, ${kindLabel.toLowerCase()}` : name}
      // av-cover: the night vignette in globals.css, shared with framed art.
      className={clsx("av-cover @container relative isolate overflow-hidden", ratio === "auto" ? "h-full w-full" : "w-full", className)}
      style={{
        aspectRatio: ratio === "auto" ? undefined : ratio,
        color: ink,
        background: `linear-gradient(155deg, ${accent} 0%, ${accent} 38%, ${far} 100%)`,
      }}
    >
      {/* Spotlight rings in the top-right corner, away from the name. */}
      <div
        aria-hidden
        className="absolute -right-[18cqi] -top-[26cqi] -z-10 aspect-square w-[78cqi] rounded-full"
        style={{
          background: `repeating-radial-gradient(circle at center, transparent 0 7cqi, ${dark ? "rgb(255 255 255/.10)" : "rgb(0 0 0/.08)"} 7cqi calc(7cqi + 1px))`,
          maskImage: "radial-gradient(closest-side, #000 55%, transparent)",
        }}
      />
      <div
        aria-hidden
        className="absolute -right-[10cqi] -top-[16cqi] -z-10 aspect-square w-[52cqi] rounded-full"
        style={{ background: `radial-gradient(closest-side, ${dark ? "rgb(255 255 255/.16)" : "rgb(255 255 255/.32)"}, transparent)` }}
      />
      <div className="flex h-full flex-col justify-between p-[max(14px,5.5cqi)]">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="inline-flex min-w-0 max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-1 font-mono text-[11px] uppercase leading-4 tracking-[.06em] @[240px]:px-2.5 @[240px]:text-[12px] @[240px]:tracking-[.08em]"
            style={{ borderColor: dark ? "rgb(255 255 255/.45)" : "rgb(0 0 0/.35)" }}
          >
            <Icon size={13} strokeWidth={2} aria-hidden className="shrink-0" />
            <span className="truncate">{kindLabel ?? "Project"}</span>
          </span>
        </div>
        <p
          aria-hidden
          className={clsx(
            "max-w-[92%] font-extrabold uppercase leading-[.88] tracking-[-.02em] [overflow-wrap:anywhere] [text-wrap:balance]",
            nameSize(name),
          )}
          style={{ fontVariationSettings: '"wdth" 75, "opsz" 96' }}
        >
          {name}
        </p>
      </div>
    </div>
  );
}
