"use client";
// 3D tilt toward the pointer with a spring back. Off for touch and reduced motion.
import { useEffect, useRef, type ReactNode } from "react";
import clsx from "clsx";
import { gsap, registerGsap, prefersReduced } from "@/lib/motion";

export interface TiltProps {
  children: ReactNode;
  /** Max rotation in degrees. Default 6. */
  max?: number;
  className?: string;
}

export default function Tilt({ children, max = 6, className }: TiltProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReduced() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    registerGsap();
    gsap.set(el, { transformPerspective: 900 });
    const rx = gsap.quickTo(el, "rotationX", { duration: 0.5, ease: "power3" });
    const ry = gsap.quickTo(el, "rotationY", { duration: 0.5, ease: "power3" });
    const move = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      const px = (e.clientX - b.left) / b.width - 0.5;
      const py = (e.clientY - b.top) / b.height - 0.5;
      ry(px * max * 2);
      rx(-py * max * 2);
    };
    const leave = () => gsap.to(el, { rotationX: 0, rotationY: 0, duration: 0.8, ease: "elastic.out(1, 0.5)", overwrite: "auto" });
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      gsap.set(el, { clearProps: "transform" });
    };
  }, [max]);

  return (
    <div ref={ref} className={clsx("will-change-transform [transform-style:preserve-3d]", className)}>
      {children}
    </div>
  );
}
