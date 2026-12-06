"use client";
// Text whose characters (or words) rise out of a mask on first entry. Plays once; the split is
// undone afterward so the DOM returns to plain text. Reduced motion: a 150ms fade.
import { useRef, type ElementType } from "react";
import clsx from "clsx";
import { SplitText, gsap, registerGsap, prefersReduced, inViewportNow, useIsoLayoutEffect, EASE } from "@/lib/motion";
import { revealOnce } from "./Reveal";

export interface SplitRevealProps {
  text: string;
  /** Element to render; defaults to "span". */
  as?: ElementType;
  /** chars: 28ms stagger (room titles); words: 60ms stagger (wall text). */
  by?: "chars" | "words";
  /** Seconds per character/word rise. Default .8. */
  duration?: number;
  delay?: number;
  id?: string;
  className?: string;
}

export default function SplitReveal({ text, as: Tag = "span", by = "chars", duration = 0.8, delay = 0, id, className }: SplitRevealProps) {
  const ref = useRef<HTMLElement>(null);

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || inViewportNow(el)) return;
    if (prefersReduced()) return revealOnce(el, { opacity: 0 }, { opacity: 1, duration: 0.15, ease: "none" });

    registerGsap();
    const split = SplitText.create(el, { type: by === "chars" ? "words,chars" : "words", mask: "words" });
    const parts = by === "chars" ? split.chars : split.words;
    gsap.set(parts, { yPercent: 110 });
    let tween: gsap.core.Tween | null = null;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        tween = gsap.to(parts, {
          yPercent: 0,
          duration,
          delay,
          ease: EASE.out,
          stagger: by === "chars" ? 0.028 : 0.06,
          onComplete: () => split.revert(),
        });
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      tween?.kill();
      split.revert();
    };
  }, [text, by, duration, delay]);

  return (
    <Tag ref={ref} id={id} className={clsx(className)}>
      {text}
    </Tag>
  );
}
