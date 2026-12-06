// Shared UI contracts (types and constants only). Frozen before builder waves; see DESIGN.md §6.
import type { ReactNode } from "react";
import type { Media } from "./content-types";

export type { Media };

export const ROOMS = [
  { id: "lobby", no: "00", label: "Start" },
  { id: "hello", no: "01", label: "Hello" },
  { id: "experience", no: "02", label: "Experience" },
  { id: "work", no: "03", label: "Selected work" },
  { id: "studio", no: "04", label: "Kitchen Labs" },
  { id: "hackathons", no: "05", label: "Hackathons" },
  { id: "awards", no: "06", label: "Awards" },
  { id: "certifications", no: "07", label: "Certifications" },
  { id: "education", no: "08", label: "Education" },
  { id: "tools", no: "09", label: "Tools" },
  { id: "beyond", no: "10", label: "Beyond work" },
  { id: "contact", no: "11", label: "Contact" },
] as const;

export type RoomId = (typeof ROOMS)[number]["id"];

export interface FrameProps {
  media: Media | null;
  fallback: { name: string; accent: string; kindLabel?: string };
  ratio?: "16/10" | "4/5" | "auto";
  href?: string;
  vtName?: string;
  sizes: string;
  priority?: boolean;
  accent?: string;
  cursorLabel?: string;
  className?: string;
}

export interface PlacardProps {
  title: string;
  meta?: string[];
  accent?: string;
  children?: ReactNode;
}

export interface RoomHeaderProps {
  id: RoomId;
  title: string;
  stat?: string;
}

export interface RevealProps {
  delay?: number;
  y?: number;
  children: ReactNode;
  className?: string;
}

export type SoundName = "clunk" | "tick" | "whoosh";

export type Lights = "on" | "off";

/** One wall tile: a project screen cut from the prebuilt atlas. */
export interface WallTile {
  slug: string;
  name: string;
  accent: string;
  cell: number; // index into the atlas grid, row-major
}

export interface WallAtlas {
  src: string; // e.g. "/wall/wall-48.webp"
  w: number;
  h: number;
  cellW: number;
  cellH: number;
  cols: number;
}

/** Written by scripts/build-media.mjs to lib/generated/media.json; read only by lib/content.ts. */
export interface MediaManifest {
  wall: { desktop: WallTile[]; mobile: WallTile[]; atlas?: { desktop: WallAtlas; mobile: WallAtlas } };
  thumbs: Record<string, Media>; // slug -> 640px-wide thumbnail
}

// DOM attribute protocol read by the system kit:
//   data-cursor="link" | "view" | "drag", data-cursor-label="Open",
//   data-accent="#hex" (sets --accent while in view / hovered),
//   data-magnetic (pulls toward pointer), data-room="NN".
