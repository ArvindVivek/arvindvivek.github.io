"use client";
// Custom cursor (DESIGN.md §2): dot + lagging ring by day, a warm flashlight beam at night.
// Fine pointers only and never under reduced motion; otherwise nothing is rendered.
import { useEffect, useRef } from "react";
import { useFinePointer, useReducedMotion } from "@/lib/env";
import { gsap, registerGsap } from "@/lib/motion";
import { readableOn } from "@/lib/color";

type State = "idle" | "link" | "view" | "drag" | "hidden";

const MAGNET_RANGE = 80; // px from the element edge where the pull starts
const MAGNET_MAX = 10; // px of travel at most

export default function Cursor() {
  const fine = useFinePointer();
  const reduced = useReducedMotion();
  if (!fine || reduced) return null;
  return <CursorImpl />;
}

function CursorImpl() {
  const root = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const beam = useRef<HTMLDivElement>(null);

  useEffect(() => {
    registerGsap();
    const html = document.documentElement;
    const r = root.current!;
    html.classList.add("has-cursor");

    const dotX = gsap.quickSetter(dot.current!, "x", "px");
    const dotY = gsap.quickSetter(dot.current!, "y", "px");
    const ringX = gsap.quickTo(ring.current!, "x", { duration: 0.35, ease: "power3" });
    const ringY = gsap.quickTo(ring.current!, "y", { duration: 0.35, ease: "power3" });
    const beamX = gsap.quickTo(beam.current!, "x", { duration: 0.6, ease: "power3" });
    const beamY = gsap.quickTo(beam.current!, "y", { duration: 0.6, ease: "power3" });

    let state: State = "idle";
    let target: Element | null = null;
    const pulled = new Set<HTMLElement>();
    const offsets = new WeakMap<HTMLElement, { x: number; y: number }>();

    const setState = (next: State, el: Element | null) => {
      const text = next === "view" ? el?.getAttribute("data-cursor-label") || "Open" : next === "drag" ? el?.getAttribute("data-cursor-label") || "Drag" : "";
      if (label.current) label.current.textContent = text;
      if (next === "view" || next === "drag") {
        const accent = el?.closest("[data-accent]")?.getAttribute("data-accent") || getComputedStyle(html).getPropertyValue("--accent");
        if (label.current) label.current.style.color = readableOn(accent);
      }
      if (next === state) return;
      state = next;
      r.dataset.state = next;
    };

    const resolve = (el: Element | null) => {
      if (!el || el === target) return;
      target = el;
      if (el.closest('input,textarea,select,[contenteditable="true"]')) return setState("hidden", el);
      const marked = el.closest("[data-cursor]");
      const kind = marked?.getAttribute("data-cursor");
      if (kind === "view" || kind === "drag" || kind === "link") return setState(kind, marked);
      if (el.closest("a[href],button,[role=button],label,summary")) return setState("link", el);
      setState("idle", null);
    };

    const magnet = (x: number, y: number) => {
      document.querySelectorAll<HTMLElement>("[data-magnetic]").forEach((el) => {
        const off = offsets.get(el) ?? { x: 0, y: 0 };
        const b = el.getBoundingClientRect();
        const left = b.left - off.x;
        const top = b.top - off.y;
        const dx = Math.max(left - x, 0, x - (left + b.width));
        const dy = Math.max(top - y, 0, y - (top + b.height));
        if (Math.hypot(dx, dy) < MAGNET_RANGE) {
          const cx = left + b.width / 2;
          const cy = top + b.height / 2;
          const reach = Math.max(b.width, b.height) / 2 + MAGNET_RANGE;
          const nx = gsap.utils.clamp(-MAGNET_MAX, MAGNET_MAX, ((x - cx) / reach) * MAGNET_MAX * 1.6);
          const ny = gsap.utils.clamp(-MAGNET_MAX, MAGNET_MAX, ((y - cy) / reach) * MAGNET_MAX * 1.6);
          offsets.set(el, { x: nx, y: ny });
          pulled.add(el);
          gsap.to(el, { x: nx, y: ny, duration: 0.3, ease: "power3.out", overwrite: "auto" });
        } else if (pulled.has(el)) {
          pulled.delete(el);
          offsets.set(el, { x: 0, y: 0 });
          gsap.to(el, { x: 0, y: 0, duration: 0.7, ease: "elastic.out(1, 0.45)", overwrite: "auto" });
        }
      });
    };

    let shown = false;
    let raf = 0;
    let last = { x: 0, y: 0 };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      dotX(e.clientX);
      dotY(e.clientY);
      ringX(e.clientX);
      ringY(e.clientY);
      beamX(e.clientX);
      beamY(e.clientY);
      if (!shown) {
        shown = true;
        gsap.set([ring.current, beam.current], { x: e.clientX, y: e.clientY });
        r.dataset.visible = "true";
      }
      resolve(e.target as Element);
      r.dataset.nobeam = (e.target as Element)?.closest?.("[data-no-beam]") ? "true" : "false";
      last = { x: e.clientX, y: e.clientY };
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0;
        magnet(last.x, last.y);
      });
    };
    const leave = (e: PointerEvent) => {
      if (e.relatedTarget) return;
      shown = false;
      r.dataset.visible = "false";
    };
    const down = () => r.setAttribute("data-down", "true");
    const up = () => r.removeAttribute("data-down");
    // Elements can change under a still pointer (route change, dialog); re-resolve on scroll and clicks.
    const recheck = () => {
      target = null;
      const el = document.elementFromPoint(last.x, last.y);
      if (shown && el) resolve(el);
    };

    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerout", leave);
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("scroll", recheck, { passive: true });
    window.addEventListener("click", recheck);
    return () => {
      html.classList.remove("has-cursor");
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerout", leave);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("scroll", recheck);
      window.removeEventListener("click", recheck);
      pulled.forEach((el) => gsap.set(el, { x: 0, y: 0 }));
    };
  }, []);

  return (
    <div
      ref={root}
      aria-hidden
      data-cursor-root
      data-state="idle"
      data-visible="false"
      className="group/c pointer-events-none fixed inset-0 z-[var(--z-cursor)] opacity-0 transition-opacity duration-200 data-[visible=true]:opacity-100"
    >
      <style href="av-cursor" precedence="medium">
        {`html.has-cursor, html.has-cursor * { cursor: none !important; }
html.has-cursor input, html.has-cursor textarea, html.has-cursor select, html.has-cursor [contenteditable="true"] { cursor: auto !important; }`}
      </style>
      {/* Night beam: 520px warm glow, screen-blended. */}
      <div ref={beam} className="absolute left-0 top-0 mix-blend-screen">
        <div
          className="size-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0 transition-opacity duration-500 in-data-[lights=off]:opacity-[.16] group-data-[nobeam=true]/c:!opacity-0 group-data-[state=hidden]/c:!opacity-0"
          style={{ background: "radial-gradient(closest-side, var(--beam), rgb(255 226 176 / .35) 45%, transparent)" }}
        />
      </div>
      <div ref={ring} className="absolute left-0 top-0">
        <div
          className={[
            "grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-ink/70 transition-[width,height,background-color,border-color,opacity,scale] duration-[420ms] ease-[cubic-bezier(.16,1,.3,1)]",
            "in-data-[lights=off]:opacity-0",
            "group-data-[state=link]/c:scale-160 group-data-[state=link]/c:border-accent group-data-[state=link]/c:bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] group-data-[state=link]/c:opacity-100",
            "group-data-[state=view]/c:size-[88px] group-data-[state=view]/c:border-transparent group-data-[state=view]/c:bg-accent group-data-[state=view]/c:opacity-100",
            "group-data-[state=drag]/c:size-[88px] group-data-[state=drag]/c:border-transparent group-data-[state=drag]/c:bg-accent group-data-[state=drag]/c:opacity-100",
            "group-data-[state=hidden]/c:opacity-0 group-data-[down=true]/c:scale-90",
          ].join(" ")}
        >
          <span
            ref={label}
            className="label whitespace-nowrap font-medium opacity-0 transition-opacity duration-200 group-data-[state=drag]/c:opacity-100 group-data-[state=view]/c:opacity-100"
          />
        </div>
      </div>
      <div ref={dot} className="absolute left-0 top-0">
        <div className="size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink transition-opacity duration-200 group-data-[state=hidden]/c:opacity-0 group-data-[state=view]/c:opacity-0 group-data-[state=drag]/c:opacity-0" />
      </div>
    </div>
  );
}
