// A drawn medal: rim with reeded edge, bevel, domed face, embossed category icon, placement and year on the rim.
// Pure SVG (no photos). Finishes come from DESIGN.md §2.
import { useId } from "react";
import { Briefcase, FlaskConical, GraduationCap, HeartHandshake, Music, Rocket, Shield, Trophy, type LucideIcon } from "lucide-react";
import type { AwardCategory } from "@/lib/content-types";

export type Finish = "gold" | "silver" | "bronze" | "steel";

// light/dark are the DESIGN.md endpoints; mid and deep are mixes for the face and the lettering.
const FINISHES: Record<Finish, { light: string; mid: string; dark: string; deep: string }> = {
  gold: { light: "#F5D76E", mid: "#D9AC2B", dark: "#B8860B", deep: "#6E4D05" },
  silver: { light: "#E6E8EB", mid: "#B6BAC0", dark: "#8E949C", deep: "#4B5058" },
  bronze: { light: "#E0A36A", mid: "#B8763A", dark: "#8C5523", deep: "#4F2D0E" },
  steel: { light: "#C9CCD1", mid: "#98999E", dark: "#5F656D", deep: "#2F3338" },
};

export const CATEGORY_ICONS: Record<AwardCategory, LucideIcon> = {
  hackathon: Trophy,
  startup: Rocket,
  cyber: Shield,
  academic: GraduationCap,
  stem: FlaskConical,
  music: Music,
  service: HeartHandshake,
  work: Briefcase,
};

export interface MedalProps {
  finish: Finish;
  category: AwardCategory;
  year: number | null;
  /** Short top-rim text, e.g. "1st place". */
  label: string;
  size?: number;
  className?: string;
}

export default function Medal({ finish, category, year, label, size = 120, className }: MedalProps) {
  const uid = useId().replace(/:/g, "");
  const f = FINISHES[finish];
  const Icon = CATEGORY_ICONS[category] ?? Trophy;
  const top = `${uid}-top`;
  const bottom = `${uid}-bot`;
  const rimText = { fontFamily: "var(--font-plex), monospace", fontWeight: 500, fontSize: 7.5, letterSpacing: 1.4 } as const;

  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={`${finish} medal`} className={className}>
      <defs>
        <linearGradient id={`${uid}-rim`} x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor={f.light} />
          <stop offset="0.45" stopColor={f.mid} />
          <stop offset="1" stopColor={f.dark} />
        </linearGradient>
        <linearGradient id={`${uid}-bevel`} x1="0.9" y1="1" x2="0.1" y2="0">
          <stop offset="0" stopColor={f.light} />
          <stop offset="0.55" stopColor={f.mid} />
          <stop offset="1" stopColor={f.dark} />
        </linearGradient>
        <radialGradient id={`${uid}-face`} cx="0.35" cy="0.28" r="0.85">
          <stop offset="0" stopColor={f.light} />
          <stop offset="0.55" stopColor={f.mid} />
          <stop offset="1" stopColor={f.dark} />
        </radialGradient>
        <radialGradient id={`${uid}-gloss`} cx="0.3" cy="0.2" r="0.6">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <path id={top} d="M 14,60 A 46,46 0 0 1 106,60" />
        <path id={bottom} d="M 7,60 A 53,53 0 0 0 113,60" />
      </defs>

      {/* Rim, with a reeded (ridged) edge drawn as fine dashes. */}
      <circle cx="60" cy="60" r="58" fill={`url(#${uid}-rim)`} />
      <circle cx="60" cy="60" r="57" fill="none" stroke={f.deep} strokeOpacity="0.28" strokeWidth="2" strokeDasharray="0.9 1.9" />
      <circle cx="60" cy="60" r="58" fill="none" stroke={f.deep} strokeOpacity="0.45" strokeWidth="0.8" />
      <circle cx="60" cy="60" r="55.2" fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth="0.7" />

      {/* Lettering channel (reversed gradient so it reads as a recess). */}
      <circle cx="60" cy="60" r="52.5" fill={`url(#${uid}-bevel)`} />
      <circle cx="60" cy="60" r="52.5" fill="none" stroke={f.deep} strokeOpacity="0.35" strokeWidth="0.8" />

      <g fill={f.deep} style={rimText} textAnchor="middle">
        <text transform="translate(0.4 0.5)" fill="#fff" fillOpacity="0.45">
          <textPath href={`#${top}`} startOffset="50%">{label.toUpperCase()}</textPath>
        </text>
        <text>
          <textPath href={`#${top}`} startOffset="50%">{label.toUpperCase()}</textPath>
        </text>
        {year !== null && (
          <>
            <text transform="translate(0.4 0.5)" fill="#fff" fillOpacity="0.45">
              <textPath href={`#${bottom}`} startOffset="50%">{year}</textPath>
            </text>
            <text>
              <textPath href={`#${bottom}`} startOffset="50%">{year}</textPath>
            </text>
          </>
        )}
      </g>
      {/* Side dots between top and bottom lettering. */}
      <circle cx="11" cy="60" r="1.4" fill={f.deep} fillOpacity="0.6" />
      <circle cx="109" cy="60" r="1.4" fill={f.deep} fillOpacity="0.6" />

      {/* Domed face. */}
      <circle cx="60" cy="60" r="39.5" fill={f.dark} />
      <circle cx="60" cy="60" r="38" fill={`url(#${uid}-face)`} />
      <circle cx="60" cy="60" r="38" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="0.8" />
      <circle cx="60" cy="60" r="31" fill="none" stroke={f.deep} strokeOpacity="0.25" strokeWidth="0.7" />

      {/* Embossed icon: light edge down-right, dark edge up-left, body in the face tone. */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Icon x={41.9} y={42.1} size={36} strokeWidth={1.9} color="#fff" strokeOpacity={0.75} />
        <Icon x={41.2} y={41.4} size={36} strokeWidth={1.9} color={f.deep} strokeOpacity={0.9} />
        <Icon x={42} y={41.8} size={36} strokeWidth={1.6} color={f.dark} />
      </g>

      <circle cx="60" cy="60" r="38" fill={`url(#${uid}-gloss)`} />
    </svg>
  );
}
