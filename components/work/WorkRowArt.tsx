"use client";
// Selected-work row art (DESIGN.md §4 "03"): a clip-path reveal from the bottom while the image
// counter-scales 1.2 → 1, then on hover an accent glow and a crossfade through the gallery.
// Touch and reduced motion skip the cycle; reduced motion gets the 150ms fade only.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Media } from "@/lib/content-types";
import { gsap, registerGsap, prefersReduced, inViewportNow, useIsoLayoutEffect, DUR, EASE } from "@/lib/motion";
import { useFinePointer, useReducedMotion } from "@/lib/env";

const CYCLE_MS = 900; // DESIGN.md: crossfade through the gallery every 900ms

export default function WorkRowArt({ gallery, accent, children }: { gallery: Media[]; accent: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const fine = useFinePointer();
  const reduced = useReducedMotion();
  const cycle = fine && !reduced && gallery.length > 0;
  const [armed, setArmed] = useState(false); // gallery images mount on first hover, not on page load
  const [hover, setHover] = useState(false);
  const [idx, setIdx] = useState(-1); // -1 = the cover itself

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || inViewportNow(el)) return;
    registerGsap();
    const img = el.querySelector<HTMLElement>(".av-frame-img");
    const ctx = gsap.context(() => {
      if (prefersReduced()) gsap.set(el, { opacity: 0 });
      else {
        gsap.set(el, { clipPath: "inset(100% 0% 0% 0%)" });
        if (img) gsap.set(img, { scale: 1.2 });
      }
    });
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        ctx.add(() => {
          if (prefersReduced()) {
            gsap.to(el, { opacity: 1, duration: DUR.reducedFade, ease: "none" });
            return;
          }
          gsap.to(el, { clipPath: "inset(0% 0% 0% 0%)", duration: DUR.reveal, ease: EASE.out, clearProps: "clipPath" });
          if (img) gsap.to(img, { scale: 1, duration: DUR.reveal, ease: EASE.out, clearProps: "transform" });
        });
      },
      // The huge top margin counts everything above the viewport as seen, so a jump (anchor link)
      // past a row still reveals it instead of leaving it clipped.
      { rootMargin: "100000px 0px -10% 0px" },
    );
    // Observe the unclipped parent: Chromium applies the target's own clip-path to intersection,
    // so a fully clipped element would never report itself as visible.
    io.observe(el.parentElement ?? el);
    return () => {
      io.disconnect();
      ctx.revert();
    };
  }, []);

  useEffect(() => {
    if (!hover || !cycle) return;
    const t = window.setInterval(() => setIdx((i) => (i + 1 >= gallery.length ? -1 : i + 1)), CYCLE_MS);
    return () => window.clearInterval(t);
  }, [hover, cycle, gallery.length]);

  const shown = hover && cycle ? idx : -1;

  return (
    <div
      ref={ref}
      className="group/art relative rounded-[var(--r-frame)] transition-shadow duration-[420ms] hover:shadow-[0_30px_80px_-20px_var(--glow)] [&_.av-frame:hover_.av-frame-img]:scale-[1.03]"
      style={{ "--glow": `color-mix(in srgb, ${accent} 45%, transparent)` } as CSSProperties}
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse" || !cycle) return;
        setArmed(true);
        setHover(true);
      }}
      onPointerLeave={() => {
        setHover(false);
        setIdx(-1);
      }}
    >
      {children}
      {armed && (
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[var(--r-frame)]">
          {gallery.map((g, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={g.src}
              src={g.src}
              alt=""
              width={g.w ?? 1600}
              height={g.h ?? 1000}
              decoding="async"
              className="absolute inset-0 h-full w-full scale-[1.03] object-cover transition-opacity duration-[420ms]"
              style={{ opacity: shown === i ? 1 : 0 }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
