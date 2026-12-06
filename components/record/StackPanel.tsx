"use client";
// One featured Experience panel (DESIGN.md §4 02). Panels are `position: sticky`; the next one
// slides over this one while this one scrubs to scale .94 / brightness .9 (the only scroll-scrubbed
// motion outside the Lobby). Tall panels (expanded, or long copy) stick by their bottom edge
// instead, so every line stays reachable.
import { useEffect, useId, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import type { ExperienceView } from "@/lib/content";
import LogoPlaque from "@/components/ui/LogoPlaque";
import { gsap, useGsap } from "@/lib/motion";
import Collapse, { Highlights } from "./Collapse";

const TOP = 88; // clears the 56px nav bar with breathing room
const VISIBLE = 3; // highlights shown before "Show more"

export interface StackPanelProps {
  entry: ExperienceView;
  index: number;
  isLast: boolean;
}

export default function StackPanel({ entry, index, isLast }: StackPanelProps) {
  const root = useRef<HTMLElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const uid = useId();
  const [role, setRole] = useState(0);
  const [open, setOpen] = useState(false);
  const r = entry.roles[role];
  const roleRange = entry.roleRanges[role] ?? entry.range;
  const first = r.highlights.slice(0, VISIBLE);
  const rest = r.highlights.slice(VISIBLE);

  // Stick by the top edge when the panel fits, by the bottom edge when it is taller than the screen.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const fit = () => el.style.setProperty("--stick-top", `${Math.min(TOP, window.innerHeight - el.offsetHeight - 16)}px`);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);

  // Scrub: while the next panel slides over, this one recedes.
  useGsap(
    root,
    () => {
      const next = root.current?.nextElementSibling;
      if (isLast || !next || !inner.current) return;
      // fromTo with an explicit "brightness(1)": tweening from the computed "none" starts near black.
      gsap.fromTo(
        inner.current,
        { scale: 1, filter: "brightness(1)" },
        {
          scale: 0.94,
          filter: "brightness(.9)",
          ease: "none",
          scrollTrigger: { trigger: next, start: "top bottom", end: `top ${TOP}px`, scrub: true },
        },
      );
    },
    [isLast],
  );

  return (
    <article
      ref={root}
      id={`exp-${entry.id}`}
      aria-labelledby={`${uid}-org`}
      data-accent={entry.accent}
      data-exp-panel
      className="sticky mb-6 last:mb-0"
      style={{ top: "var(--stick-top, 88px)", zIndex: 20 + index }}
    >
      <div
        ref={inner}
        className="grid origin-top overflow-hidden rounded-[20px] border border-line bg-wall-2 shadow-[0_1px_0_rgb(20_19_17/.08),0_28px_60px_-28px_rgb(20_19_17/.4)] in-data-[lights=off]:shadow-none md:min-h-[78svh] md:grid-cols-12"
      >
        <div
          className="flex h-[120px] items-center px-6 md:col-span-5 md:h-auto md:justify-center md:px-0"
          style={{ background: `color-mix(in srgb, ${entry.accent} 12%, var(--wall-2))` }}
        >
          {/* LogoPlaque tops out at 96px; the desktop block scales it to the spec's 160px. */}
          <div className="size-24 md:size-40">
            <LogoPlaque src={entry.logo} name={entry.org} size="lg" className="origin-top-left md:scale-[1.6667]" />
          </div>
        </div>

        <div className="flex flex-col gap-5 p-6 md:col-span-7 md:justify-center md:p-12">
          <p className="label text-ink-3">{entry.categoryLabel}</p>
          <div>
            <div className="flex items-start gap-3">
              <h3
                id={`${uid}-org`}
                className="text-[clamp(34px,4.2vw,60px)] font-bold leading-[.98] tracking-[-.01em] [font-variation-settings:'wdth'_80]"
              >
                {entry.org}
              </h3>
              {entry.orgUrl && (
                <a
                  href={entry.orgUrl}
                  target="_blank"
                  rel="noopener"
                  aria-label={`${entry.org} website`}
                  data-cursor="link"
                  className="mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-line text-ink-2 transition-colors hover:border-ink hover:text-ink"
                >
                  <ArrowUpRight size={16} aria-hidden />
                </a>
              )}
            </div>
          </div>

          {entry.roles.length > 1 && (
            <div role="tablist" aria-label={`Roles at ${entry.org}`} className="flex flex-wrap gap-2">
              {entry.roles.map((x, i) => (
                <button
                  key={x.title + i}
                  type="button"
                  role="tab"
                  id={`${uid}-tab-${i}`}
                  aria-selected={i === role}
                  aria-controls={`${uid}-roles`}
                  tabIndex={i === role ? 0 : -1}
                  data-cursor="link"
                  onClick={() => {
                    setRole(i);
                    setOpen(false);
                  }}
                  onKeyDown={(e) => {
                    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                    if (!d) return;
                    e.preventDefault();
                    const n = (i + d + entry.roles.length) % entry.roles.length;
                    setRole(n);
                    setOpen(false);
                    document.getElementById(`${uid}-tab-${n}`)?.focus();
                  }}
                  className={clsx(
                    "h-9 rounded-full border px-4 text-[14px] font-semibold transition-colors",
                    i === role ? "border-ink bg-ink text-wall" : "border-line text-ink-2 hover:border-ink hover:text-ink",
                  )}
                >
                  {x.title}
                </button>
              ))}
            </div>
          )}

          <div id={`${uid}-roles`} role={entry.roles.length > 1 ? "tabpanel" : undefined} aria-labelledby={entry.roles.length > 1 ? `${uid}-tab-${role}` : undefined} className="space-y-5">
            <div>
              <p className="text-[clamp(19px,1.7vw,24px)] font-semibold leading-tight">{r.title}</p>
              <p className="label mt-2 text-ink-3">
                {roleRange.label} <span aria-hidden>·</span> {entry.location}
              </p>
            </div>
            <p className="max-w-[62ch] text-ink-2 xl:text-[17px] xl:leading-7">{r.summary}</p>
            <Highlights items={first} accent={entry.accent} className="max-w-[62ch]" />
            {rest.length > 0 && (
              <>
                <Collapse open={open} id={`${uid}-more`} labelledBy={`${uid}-btn`} className="max-w-[62ch]">
                  <Highlights items={rest} accent={entry.accent} className="pb-1" />
                </Collapse>
                <button
                  type="button"
                  id={`${uid}-btn`}
                  aria-expanded={open}
                  aria-controls={`${uid}-more`}
                  data-cursor="link"
                  onClick={() => setOpen((v) => !v)}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-ink/80 px-5 text-[15px] font-semibold transition-colors hover:bg-ink hover:text-wall"
                >
                  {open ? "Show less" : `Show ${rest.length} more`}
                  <ChevronDown size={16} aria-hidden className={clsx("transition-transform duration-[420ms]", open && "rotate-180")} />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
