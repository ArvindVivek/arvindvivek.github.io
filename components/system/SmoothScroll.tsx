"use client";
// Lenis smooth scroll (DESIGN.md §5). Off for touch and reduced motion; native scroll then.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { gsap, ScrollTrigger, registerGsap, prefersReduced } from "@/lib/motion";
import { useFinePointer, useReducedMotion } from "@/lib/env";

export interface SmoothScrollApi {
  /** Smoothly scrolls to an element, "#id" selector or y offset. */
  scrollTo: (target: string | number | HTMLElement, opts?: { immediate?: boolean; offset?: number }) => void;
  /** Freezes page scroll (dialogs, the mobile sheet). Calls nest; each lock needs one unlock. */
  lock: () => void;
  unlock: () => void;
}

const Ctx = createContext<SmoothScrollApi | null>(null);

export function useSmoothScroll(): SmoothScrollApi {
  const api = useContext(Ctx);
  if (!api) throw new Error("useSmoothScroll must be used inside <SmoothScroll>");
  return api;
}

export default function SmoothScroll({ children }: { children: ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null);
  const locks = useRef(0);
  const fine = useFinePointer();
  const reduced = useReducedMotion();
  const pathname = usePathname();

  useEffect(() => {
    if (!fine || reduced) return;
    registerGsap();
    const lenis = new Lenis({ lerp: 0.1, anchors: false });
    lenisRef.current = lenis;
    if (locks.current > 0) lenis.stop();
    lenis.on("scroll", ScrollTrigger.update);
    const raf = (t: number) => lenis.raf(t * 1000);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(raf);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [fine, reduced]);

  // New route: start at the top (or the hash target) without a smooth glide.
  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    lenis.resize();
    if (!window.location.hash) lenis.scrollTo(0, { immediate: true });
  }, [pathname]);

  const scrollTo = useCallback<SmoothScrollApi["scrollTo"]>((target, opts) => {
    const lenis = lenisRef.current;
    if (lenis) {
      lenis.scrollTo(target, { immediate: opts?.immediate, offset: opts?.offset ?? 0, duration: 1.2 });
      return;
    }
    const el = typeof target === "string" ? document.querySelector(target) : target;
    const behavior: ScrollBehavior = opts?.immediate || prefersReduced() ? "auto" : "smooth";
    if (typeof el === "number") window.scrollTo({ top: el, behavior });
    else if (el instanceof HTMLElement) {
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + (opts?.offset ?? 0), behavior });
    }
  }, []);

  const lock = useCallback(() => {
    locks.current += 1;
    if (locks.current > 1) return;
    lenisRef.current?.stop();
    const root = document.documentElement;
    const bar = window.innerWidth - root.clientWidth;
    root.style.overflow = "hidden";
    if (bar > 0) document.body.style.paddingRight = `${bar}px`;
  }, []);

  const unlock = useCallback(() => {
    locks.current = Math.max(0, locks.current - 1);
    if (locks.current > 0) return;
    lenisRef.current?.start();
    document.documentElement.style.overflow = "";
    document.body.style.paddingRight = "";
  }, []);

  const api = useMemo(() => ({ scrollTo, lock, unlock }), [scrollTo, lock, unlock]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
