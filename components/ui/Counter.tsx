"use client";
// Counts a stat up over 1.2s on first entry, keeping its prefix/suffix ("$2M+", "1,200", "37").
// Non-numeric values, values already on screen at load, and reduced motion render as-is.
import { useRef } from "react";
import clsx from "clsx";
import { gsap, registerGsap, prefersReduced, inViewportNow, useIsoLayoutEffect } from "@/lib/motion";

export interface CounterProps {
  /** The final display value, e.g. "37", "$1.2M", "100+". */
  value: string;
  className?: string;
}

export function parseCount(value: string): { prefix: string; num: number; decimals: number; commas: boolean; suffix: string } | null {
  const m = value.match(/^(\D*?)(\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!m) return null;
  const digits = m[2];
  return {
    prefix: m[1],
    num: Number(digits.replace(/,/g, "")),
    decimals: digits.includes(".") ? digits.split(".")[1].length : 0,
    commas: digits.includes(","),
    suffix: m[3],
  };
}

export default function Counter({ value, className }: CounterProps) {
  const ref = useRef<HTMLSpanElement>(null);

  useIsoLayoutEffect(() => {
    const el = ref.current;
    const p = parseCount(value);
    if (!el || !p || prefersReduced() || inViewportNow(el)) return;
    registerGsap();
    const fmt = (n: number) =>
      p.prefix +
      n.toLocaleString("en-US", { minimumFractionDigits: p.decimals, maximumFractionDigits: p.decimals, useGrouping: p.commas }) +
      p.suffix;
    const state = { n: 0 };
    el.textContent = fmt(0);
    let tween: gsap.core.Tween | null = null;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        tween = gsap.to(state, { n: p.num, duration: 1.2, ease: "power2.out", onUpdate: () => (el.textContent = fmt(state.n)) });
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      tween?.kill();
      el.textContent = value;
    };
  }, [value]);

  return (
    <span ref={ref} className={clsx("tabular-nums", className)}>
      {value}
    </span>
  );
}
