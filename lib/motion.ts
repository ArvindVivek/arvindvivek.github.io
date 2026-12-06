"use client";
// Motion system (DESIGN.md §2). Every client animation goes through registerGsap + these constants.
import { useEffect, useLayoutEffect, useState, type DependencyList, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { Flip } from "gsap/Flip";
import { Draggable } from "gsap/Draggable";
import { InertiaPlugin } from "gsap/InertiaPlugin";

export { gsap, ScrollTrigger, SplitText, Flip, Draggable, InertiaPlugin };

let registered = false;

/** Registers every GSAP plugin once (safe to call from any effect). */
export function registerGsap(): typeof gsap {
  if (!registered && typeof window !== "undefined") {
    gsap.registerPlugin(ScrollTrigger, SplitText, Flip, Draggable, InertiaPlugin);
    registered = true;
  }
  return gsap;
}

export const EASE = {
  out: "expo.out", // enter
  inOut: "power3.inOut", // transitions
  spring: "elastic.out(1, 0.45)", // closest GSAP match to a 260/22 spring settle
} as const;

/** Seconds, for GSAP. CSS mirrors these as --dur-* tokens. */
export const DUR = { micro: 0.16, std: 0.42, reveal: 0.9, scene: 1.4, reducedFade: 0.15 } as const;
export const STAGGER = 0.06;
export const STAGGER_MAX = 8;

export const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

export function prefersReduced(): boolean {
  return typeof window !== "undefined" && window.matchMedia(REDUCED_QUERY).matches;
}

/** True when any part of the element is inside the viewport right now. */
export function inViewportNow(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
}

export const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Runs `fn` inside a gsap.context scoped to `scope` and a matchMedia that only matches
 * when motion is allowed. Everything it creates is reverted on unmount or dep change.
 * Under reduced motion it does nothing, so callers keep the static layout.
 */
export function useGsap(
  scope: RefObject<Element | null>,
  fn: () => void | (() => void),
  deps: DependencyList = [],
): void {
  useIsoLayoutEffect(() => {
    if (prefersReduced()) return;
    registerGsap();
    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => {
      mm.add("(prefers-reduced-motion: no-preference)", () => fn());
    }, scope.current ?? undefined);
    return () => {
      mm.revert();
      ctx.revert();
    };
  }, deps); // Callers own the dependency list, like useEffect.
}

/** Live "is this element on screen" flag (IntersectionObserver, rootMargin `margin`). */
export function useInViewport(ref: RefObject<Element | null>, margin = "0px"): boolean {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin]);
  return inView;
}
