"use client";
// Hackathon rail (DESIGN.md §4 "05"). Fine pointer: GSAP Draggable + Inertia on the track, and every
// badge swings with the rail's velocity (spring 120/10, max ±8°). Touch: native scroll-snap.
// Reduced motion: a static grid (CSS motion-reduce), no drag and no swing.
import { useEffect, useRef, type ReactNode } from "react";
import clsx from "clsx";
import { Draggable, gsap, registerGsap } from "@/lib/motion";
import { useFinePointer, usePageVisible, useReducedMotion } from "@/lib/env";

const MAX_SWING = 8; // degrees
const STIFFNESS = 120;
const DAMPING = 10;
const SWING_PER_PX_S = 0.008; // degrees of lean per px/s of rail speed (1000px/s reaches the 8° cap)

export default function LanyardRail({ children }: { children: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const fine = useFinePointer();
  const reduced = useReducedMotion();
  const visible = usePageVisible();
  const drag = fine && !reduced;
  const dragged = useRef(false);

  useEffect(() => {
    const vp = viewport.current;
    const el = track.current;
    if (!drag || !vp || !el) return;
    registerGsap();
    vp.scrollLeft = 0;
    const [d] = Draggable.create(el, {
      type: "x",
      bounds: vp,
      inertia: true,
      edgeResistance: 0.85,
      minimumMovement: 6,
      zIndexBoost: false,
      onDragStart: () => {
        dragged.current = true;
      },
      onRelease: () => {
        window.setTimeout(() => (dragged.current = false), 0);
      },
    });

    // Keyboard: bring a focused badge fully into view.
    const onFocus = (e: FocusEvent) => {
      const badge = (e.target as HTMLElement).closest<HTMLElement>("[data-badge]");
      if (!badge) return;
      vp.scrollLeft = 0; // focus may have scrolled the clipped viewport; the track owns position
      const v = vp.getBoundingClientRect();
      const b = badge.getBoundingClientRect();
      const pad = 24;
      let dx = 0;
      if (b.left < v.left + pad) dx = v.left + pad - b.left;
      else if (b.right > v.right - pad) dx = v.right - pad - b.right;
      if (!dx) return;
      const minX = Math.min(0, v.width - el.scrollWidth);
      const x = gsap.utils.clamp(minX, 0, (gsap.getProperty(el, "x") as number) + dx);
      gsap.to(el, { x, duration: 0.42, ease: "power3.inOut", onUpdate: () => d.update() });
    };
    vp.addEventListener("focusin", onFocus);

    return () => {
      vp.removeEventListener("focusin", onFocus);
      d.kill();
      gsap.killTweensOf(el);
      gsap.set(el, { clearProps: "transform" });
    };
  }, [drag]);

  // Swing: a damped spring per frame, driven by the track's x velocity.
  useEffect(() => {
    const el = track.current;
    if (!drag || !visible || !el) return;
    registerGsap();
    const badges = [...el.querySelectorAll<HTMLElement>("[data-badge]")];
    let lastX = gsap.getProperty(el, "x") as number;
    let angle = 0;
    let vel = 0;
    const tick = (_t: number, deltaMs: number) => {
      const dt = Math.min(0.05, deltaMs / 1000) || 1 / 60;
      const x = gsap.getProperty(el, "x") as number;
      const speed = (x - lastX) / dt;
      lastX = x;
      const target = gsap.utils.clamp(-MAX_SWING, MAX_SWING, speed * SWING_PER_PX_S); // cards lag behind the rail
      vel += (-STIFFNESS * (angle - target) - DAMPING * vel) * dt;
      angle = gsap.utils.clamp(-MAX_SWING, MAX_SWING, angle + vel * dt);
      if (Math.abs(angle) < 0.01 && Math.abs(vel) < 0.01 && target === 0) {
        if (angle !== 0) badges.forEach((b) => gsap.set(b, { rotation: 0 }));
        angle = 0;
        vel = 0;
        return;
      }
      badges.forEach((b) => gsap.set(b, { rotation: angle }));
    };
    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      badges.forEach((b) => gsap.set(b, { clearProps: "rotate,transform" }));
    };
  }, [drag, visible]);

  return (
    <div
      ref={viewport}
      data-testid="lanyard-rail"
      data-cursor={drag ? "drag" : undefined}
      data-cursor-label={drag ? "Drag" : undefined}
      className={clsx(
        "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden motion-reduce:overflow-visible",
        drag ? "overflow-hidden" : "snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-px-[var(--gutter)]",
      )}
      onClickCapture={(e) => {
        if (dragged.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <ul
        ref={track}
        className={clsx(
          "flex w-max gap-6 px-[var(--gutter)] pb-16 md:gap-8", // pb room so the badge shadow is not cut by the clip
          "motion-reduce:mx-auto motion-reduce:grid motion-reduce:w-full motion-reduce:max-w-[1440px] motion-reduce:grid-cols-1 motion-reduce:justify-items-center motion-reduce:gap-y-4 sm:motion-reduce:grid-cols-2 lg:motion-reduce:grid-cols-3",
          drag && "cursor-grab active:cursor-grabbing",
        )}
      >
        {children}
      </ul>
    </div>
  );
}
