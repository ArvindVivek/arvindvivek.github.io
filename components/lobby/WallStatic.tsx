"use client";
// DOM version of the Lobby wall: the same layout, with sprites cut from the atlas by
// background-position. Used for reduced motion (lit, static), WebGL failure or context loss, and
// as the lit state before the canvas is ready. Night uses a dim layer plus a full-color layer
// masked by a radial gradient at the pointer (--bx/--by on the stage).
import type { CSSProperties } from "react";
import type { WallAtlas, WallTile } from "@/lib/contracts";
import type { WallLayout } from "@/lib/gl/wall-layout";
import { tileDelay, sequenceDuration, type Phase } from "./useLightsSequence";

export interface WallStaticProps {
  layout: WallLayout;
  tiles: WallTile[];
  atlas: WallAtlas;
  phase: Phase;
  /** False for reduced motion: no flicker, no hover lift. */
  animate: boolean;
  className?: string;
  style?: CSSProperties;
}

function sprite(atlas: WallAtlas, cell: number, w: number, h: number): CSSProperties {
  const sx = w / atlas.cellW;
  const sy = h / atlas.cellH;
  const col = cell % atlas.cols;
  const row = Math.floor(cell / atlas.cols);
  return {
    backgroundImage: `url(${atlas.src})`,
    backgroundSize: `${atlas.w * sx}px ${atlas.h * sy}px`,
    backgroundPosition: `${-col * atlas.cellW * sx}px ${-row * atlas.cellH * sy}px`,
  };
}

export default function WallStatic({ layout, tiles, atlas, phase, animate, className, style }: WallStaticProps) {
  if (!tiles.length) return null;
  const night = phase === "night";
  const items = layout.rects.map((r) => ({ r, tile: tiles[r.index % tiles.length] }));
  const pos = (r: (typeof items)[number]["r"]): CSSProperties => ({
    left: r.x,
    top: r.y,
    width: r.w,
    height: r.h,
    transform: `translateY(calc(var(--part, 0px) * ${r.dir}))`,
  });

  return (
    <div
      aria-hidden="true"
      data-wall-static={phase}
      className={`absolute inset-0 ${className ?? ""}`}
      style={{ ...style, ["--seq-ms" as string]: `${sequenceDuration(layout.rows)}ms` }}
    >
      {night ? (
        <>
          {items.map(({ r, tile }) => (
            <div
              key={`d${r.index}`}
              className="absolute overflow-hidden rounded-[6px] border border-line"
              style={pos(r)}
            >
              <div className="absolute inset-0 opacity-[.05]" style={sprite(atlas, tile.cell, r.w, r.h)} />
            </div>
          ))}
          <div
            className="absolute inset-0"
            style={{
              WebkitMaskImage: "radial-gradient(circle 300px at var(--bx, 70%) var(--by, 40%), #000 110px, transparent 300px)",
              maskImage: "radial-gradient(circle 300px at var(--bx, 70%) var(--by, 40%), #000 110px, transparent 300px)",
            }}
          >
            {items.map(({ r, tile }) => (
              <div
                key={`b${r.index}`}
                className="absolute rounded-[6px] sepia-[.25]"
                style={{ ...pos(r), ...sprite(atlas, tile.cell, r.w, r.h) }}
              />
            ))}
          </div>
        </>
      ) : (
        items.map(({ r, tile }) => (
          <a
            key={`l${r.index}`}
            href={`/work/${tile.slug}/`}
            tabIndex={-1}
            data-cursor="view"
            data-cursor-label="Open"
            className="group absolute block"
            style={pos(r)}
          >
            <span
              className={`wall-tile block h-full w-full rounded-[6px] ${
                animate ? "transition-[transform,box-shadow] duration-[160ms] ease-out group-hover:scale-[1.04]" : ""
              } ${animate && phase === "sequence" ? "wall-tile-seq" : ""}`}
              style={{
                ...sprite(atlas, tile.cell, r.w, r.h),
                ["--accent-tile" as string]: tile.accent,
                animationDelay: `${Math.round(tileDelay(r.row, r.index))}ms`,
              }}
            />
          </a>
        ))
      )}
      <style>{`
        .wall-tile { box-shadow: 0 1px 0 rgb(20 19 17/.08), 0 18px 40px -18px rgb(20 19 17/.35); }
        a:hover > .wall-tile { box-shadow: 0 0 0 2px var(--accent-tile), 0 0 28px 4px color-mix(in srgb, var(--accent-tile) 55%, transparent); }
        .wall-tile-seq { animation: wall-tile-on 540ms linear both; }
        @keyframes wall-tile-on {
          0% { filter: brightness(.035); box-shadow: none; }
          16.7% { filter: brightness(1); box-shadow: none; }
          27.8% { filter: brightness(.7); box-shadow: none; }
          44.4% { filter: brightness(1); box-shadow: none; }
          100% { filter: brightness(1); }
        }
      `}</style>
    </div>
  );
}
