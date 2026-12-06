"use client";
// "In storage" (DESIGN.md §4 "03"): one row of small frames drifting left at 40px/s, draggable,
// paused on hover or focus, off-screen and on a hidden tab. Touch: a native swipe row with snap.
// Reduced motion: the same row, no drift.
import { useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { ArrowRight } from "lucide-react";
import { TransitionLink } from "@/components/system/Transition";
import { useFinePointer, usePageVisible, useReducedMotion } from "@/lib/env";
import { useInViewport } from "@/lib/motion";
import ProjectFrame, { type ProjectCard } from "./ProjectFrame";
import { KIND_ONE } from "./labels";

const SPEED = 40; // px per second, DESIGN.md
const DRAG_SLOP = 5; // px of movement before a press counts as a drag (and swallows the click)

function Item({ p, vt }: { p: ProjectCard; vt: boolean }) {
  return (
    <li className="w-[220px] shrink-0 snap-start md:w-[264px]">
      <ProjectFrame project={p} sizes="264px" vt={vt} />
      <p className="mt-3 truncate text-[15px] font-semibold leading-5 text-ink">{p.name}</p>
      <p className="label mt-1 truncate text-ink-3">
        {p.year} · {KIND_ONE[p.kind]}
      </p>
    </li>
  );
}

function SeeAll({ total }: { total: number }) {
  return (
    <li className="w-[220px] shrink-0 snap-start md:w-[264px]">
      <TransitionLink
        href="/work/"
        data-cursor="link"
        className="group flex aspect-[16/10] flex-col justify-between rounded-[var(--r-frame)] border border-dashed border-ink-3 p-5 text-ink transition-colors duration-[160ms] hover:border-ink hover:bg-ink hover:text-wall"
      >
        <span className="label">All work</span>
        <span className="flex items-end justify-between gap-3 text-[22px] font-[650] leading-[26px]">
          See all {total} projects
          <ArrowRight aria-hidden size={22} className="shrink-0 transition-transform duration-[160ms] group-hover:translate-x-1" />
        </span>
      </TransitionLink>
    </li>
  );
}

export default function StorageStrip({ projects, total }: { projects: ProjectCard[]; total: number }) {
  const scroller = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLUListElement>(null);
  const second = useRef<HTMLUListElement>(null);
  const fine = useFinePointer();
  const reduced = useReducedMotion();
  const visible = usePageVisible();
  const inView = useInViewport(scroller, "120px");
  const auto = fine && !reduced;
  const [held, setHeld] = useState(false); // hover, focus or drag
  const drag = useRef({ on: false, x: 0, left: 0, moved: 0 });

  useEffect(() => {
    const el = scroller.current;
    if (!auto || held || !inView || !visible || !el) return;
    let acc = el.scrollLeft;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (Math.abs(el.scrollLeft - acc) > 2) acc = el.scrollLeft; // the reader scrolled by hand
      acc += SPEED * dt;
      const a = first.current;
      const b = second.current;
      if (a && b) {
        const period = b.offsetLeft - a.offsetLeft;
        if (period > 0 && acc >= a.offsetLeft + period) acc -= period;
      }
      el.scrollLeft = acc;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [auto, held, inView, visible]);

  const items = (vt: boolean): ReactNode => (
    <>
      {projects.map((p) => (
        <Item key={p.slug} p={p} vt={vt} />
      ))}
      <SeeAll total={total} />
    </>
  );

  return (
    <div className="mt-[clamp(96px,14vh,180px)]">
      <div className="container-x mb-6 flex items-end justify-between gap-6 border-b border-line pb-4">
        <h3 className="text-[22px] font-[650] leading-[26px] text-ink">In storage</h3>
        <p className="label text-ink-3">{projects.length} more, drag to browse</p>
      </div>
      <div
        ref={scroller}
        data-testid="storage-strip"
        data-cursor={fine ? "drag" : undefined}
        data-cursor-label={fine ? "Drag" : undefined}
        className={clsx(
          "relative overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          "[mask-image:linear-gradient(to_right,transparent,#000_var(--gutter),#000_calc(100%-var(--gutter)),transparent)]",
          !auto && "snap-x snap-mandatory scroll-px-[var(--gutter)]",
          fine && "cursor-grab active:cursor-grabbing",
        )}
        onPointerEnter={(e) => e.pointerType === "mouse" && setHeld(true)}
        onPointerLeave={() => {
          if (!scroller.current?.contains(document.activeElement)) setHeld(false);
        }}
        onFocus={() => setHeld(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false);
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse" || e.button !== 0) return;
          drag.current = { on: true, x: e.clientX, left: e.currentTarget.scrollLeft, moved: 0 };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d.on) return;
          const dx = e.clientX - d.x;
          d.moved = Math.max(d.moved, Math.abs(dx));
          if (d.moved > DRAG_SLOP) {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId);
            e.currentTarget.scrollLeft = d.left - dx;
          }
        }}
        onPointerUp={() => {
          drag.current.on = false;
        }}
        onPointerCancel={() => {
          drag.current.on = false;
        }}
        onClickCapture={(e) => {
          if (drag.current.moved > DRAG_SLOP) {
            e.preventDefault();
            e.stopPropagation();
          }
          drag.current.moved = 0;
        }}
        onDragStart={(e) => e.preventDefault()}
      >
        <div className="flex w-max gap-4 px-[var(--gutter)] pb-2 md:gap-6">
          <ul ref={first} className="flex gap-4 md:gap-6" aria-label="More projects">
            {items(true)}
          </ul>
          {auto && (
            <ul ref={second} aria-hidden inert className="flex gap-4 md:gap-6">
              {items(false)}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
