"use client";
// Rise-and-fade on first entry (plays once). Already on screen at mount: shown as-is, no flash.
// Reduced motion: a 150ms fade only.
import { useRef } from "react";
import clsx from "clsx";
import type { RevealProps } from "@/lib/contracts";
import { gsap, registerGsap, prefersReduced, inViewportNow, useIsoLayoutEffect, DUR, EASE } from "@/lib/motion";

/** Hides `el` now and plays `enter` the first time it scrolls into view. Returns a cleanup. */
export function revealOnce(el: HTMLElement, hide: gsap.TweenVars, enter: gsap.TweenVars): () => void {
  registerGsap();
  const ctx = gsap.context(() => gsap.set(el, hide));
  const io = new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      ctx.add(() => gsap.to(el, enter));
    },
    { rootMargin: "0px 0px -8% 0px" },
  );
  io.observe(el);
  return () => {
    io.disconnect();
    ctx.revert();
  };
}

export default function Reveal({ delay = 0, y = 24, children, className }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || inViewportNow(el)) return;
    if (prefersReduced()) {
      return revealOnce(el, { opacity: 0 }, { opacity: 1, duration: DUR.reducedFade, ease: "none" });
    }
    return revealOnce(el, { opacity: 0, y }, { opacity: 1, y: 0, duration: DUR.reveal, ease: EASE.out, delay });
  }, [delay, y]);

  return (
    <div ref={ref} className={clsx(className)}>
      {children}
    </div>
  );
}
