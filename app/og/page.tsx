// Source for public/og.png: screenshot this page at 1200x630 with `node scripts/og.mjs`. Not indexed.
import type { Metadata } from "next";
import { getProfile, getWall } from "@/lib/content";

export const metadata: Metadata = { title: "OG image", robots: { index: false, follow: false } };

const W = 1200;
const H = 630;
const PAD = 64;
const GAP = 16;
const COUNT = 6;
const TILE_W = (W - PAD * 2 - GAP * (COUNT - 1)) / COUNT;

export default function OgPage() {
  const p = getProfile();
  const wall = getWall();
  const atlas = wall.atlas?.desktop;
  const tiles = wall.desktop.slice(0, COUNT);
  const [first, ...rest] = p.name.toUpperCase().split(" ");
  const k = atlas ? TILE_W / atlas.cellW : 1; // atlas pixels to tile pixels

  return (
    // Fixed and above grain and cursor so the site chrome never shows in the screenshot.
    <div className="night fixed left-0 top-0 z-[200] overflow-hidden bg-wall text-ink" style={{ width: W, height: H }} data-og>
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(ellipse_70%_90%_at_18%_-10%,rgb(255_226_176/.2),transparent_70%)]"
      />
      <div className="absolute flex flex-col" style={{ left: PAD, top: 56, width: W - PAD * 2 }}>
        <p className="font-mono text-[18px] uppercase tracking-[.08em] text-ink-3">Software engineer</p>
        <h1
          className="mt-3 text-[118px] font-extrabold uppercase leading-[.86] tracking-[-.02em]"
          style={{ fontVariationSettings: '"wdth" 75, "opsz" 96' }}
        >
          {first}
          <br />
          {rest.join(" ")}
        </h1>
        <p className="mt-6 max-w-[780px] text-[28px] font-medium leading-[1.2] text-ink-2">{p.headline}</p>
      </div>
      <ul className="absolute flex" style={{ left: PAD, bottom: PAD, gap: GAP }}>
        {tiles.map((t) => {
          const cols = atlas?.cols ?? 1;
          return (
            <li
              key={t.slug}
              aria-label={t.name}
              className="shrink-0 overflow-hidden rounded-[10px] border border-line shadow-[0_18px_30px_-16px_rgb(0_0_0/.8)]"
              style={{
                width: TILE_W,
                height: atlas ? atlas.cellH * k : TILE_W * 0.62,
                backgroundColor: t.accent,
                ...(atlas && {
                  backgroundImage: `url(${atlas.src})`,
                  backgroundSize: `${atlas.w * k}px ${atlas.h * k}px`,
                  backgroundPosition: `${-(t.cell % cols) * atlas.cellW * k}px ${-Math.floor(t.cell / cols) * atlas.cellH * k}px`,
                }),
              }}
            />
          );
        })}
      </ul>
    </div>
  );
}
