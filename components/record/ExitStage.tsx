"use client";
// Contact room stage: the dim DOM wall (WallStatic in its night phase, never a second WebGL
// canvas) behind the text. The cursor is a glow that reveals tiles; on touch a glow wanders a
// figure-8; under reduced motion it rests in one spot. The text block is kept clear of tiles,
// the same way the Lobby does it, so words never sit on a picture.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { WallAtlas, WallTile } from "@/lib/contracts";
import { wallLayout, type WallLayout } from "@/lib/gl/wall-layout";
import WallStatic from "@/components/lobby/WallStatic";
import { gsap } from "@/lib/motion";
import { useFinePointer, useIsMobile, usePageVisible, useReducedMotion } from "@/lib/env";

export interface ExitStageProps {
  wall: { desktop: WallTile[]; mobile: WallTile[]; atlas: { desktop: WallAtlas; mobile: WallAtlas } | null };
  children: ReactNode;
}

const PERIOD = 9; // seconds per figure-8, same as the Lobby's mobile beam

export default function ExitStage({ wall, children }: ExitStageProps) {
  const stage = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const glow = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<WallLayout | null>(null);
  const mobile = useIsMobile();
  const fine = useFinePointer();
  const reduced = useReducedMotion();
  const visible = usePageVisible();
  const [inView, setInView] = useState(false);
  const atlas = wall.atlas ? (mobile ? wall.atlas.mobile : wall.atlas.desktop) : null;
  const tiles = mobile ? wall.mobile : wall.desktop;

  // Lay the wall out around the text block; redo on resize.
  useEffect(() => {
    const s = stage.current;
    const t = text.current;
    if (!s || !t) return;
    const measure = () => {
      const sr = s.getBoundingClientRect();
      const tr = t.getBoundingClientRect();
      setLayout(wallLayout({ w: sr.width, h: sr.height }, { x: tr.left - sr.left, y: tr.top - sr.top, w: tr.width, h: tr.height }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(s);
    ro.observe(t);
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting));
    io.observe(s);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  // Glow position: follows the pointer (lagging .35s), wanders on touch, rests under reduced motion.
  useEffect(() => {
    const s = stage.current;
    const g = glow.current;
    if (!s || !g) return;
    const put = (x: number, y: number) => {
      g.style.setProperty("--bx", `${x}px`);
      g.style.setProperty("--by", `${y}px`);
    };
    const { width: w, height: h } = s.getBoundingClientRect();
    if (reduced) {
      put(w * 0.78, h * 0.3);
      return;
    }
    if (fine) {
      put(-999, -999);
      const p = { x: -999, y: -999 };
      const onMove = (e: PointerEvent) => {
        const r = s.getBoundingClientRect();
        gsap.to(p, { x: e.clientX - r.left, y: e.clientY - r.top, duration: 0.35, ease: "power3.out", overwrite: true, onUpdate: () => put(p.x, p.y) });
      };
      const onLeave = () => gsap.to(p, { x: -999, y: -999, duration: 0.6, overwrite: true, onUpdate: () => put(p.x, p.y) });
      s.addEventListener("pointermove", onMove);
      s.addEventListener("pointerleave", onLeave);
      return () => {
        s.removeEventListener("pointermove", onMove);
        s.removeEventListener("pointerleave", onLeave);
        gsap.killTweensOf(p);
      };
    }
    if (!inView || !visible) return;
    const t0 = performance.now();
    const tick = () => {
      const r = s.getBoundingClientRect();
      const a = (((performance.now() - t0) / 1000) * Math.PI * 2) / PERIOD;
      put(r.width * (0.5 + 0.36 * Math.sin(a)), r.height * (0.5 + 0.3 * Math.sin(a * 2)));
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, [reduced, fine, inView, visible]);

  return (
    <div ref={stage} className="relative flex flex-1 items-center py-20 md:py-0">
      <div ref={glow} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden motion-safe:animate-[exit-wall-in_900ms_ease-out_both]">
        {atlas && layout && <WallStatic layout={layout} tiles={tiles} atlas={atlas} phase="night" animate={false} />}
      </div>
      <style>{`@keyframes exit-wall-in { from { opacity: 0 } to { opacity: 1 } }`}</style>
      <div className="container-x relative">
        <div ref={text} className="max-w-[820px]">
          {children}
        </div>
      </div>
    </div>
  );
}
