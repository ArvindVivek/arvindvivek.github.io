"use client";
// Project gallery (DESIGN.md "/work/[slug]/"): a scroll-snap rail of mixed-ratio frames; a click
// opens a lightbox Dialog with previous / next buttons, arrow keys and Esc.
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Media } from "@/lib/content-types";
import Dialog from "@/components/ui/Dialog";

export default function Gallery({ items, name }: { items: Media[]; name: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const n = items.length;
  const go = (step: number) => setOpen((i) => (i === null ? i : (i + step + n) % n));

  useEffect(() => {
    if (open === null || n < 2) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setOpen((i) => (i === null ? i : (i + 1) % n));
      else if (e.key === "ArrowLeft") setOpen((i) => (i === null ? i : (i - 1 + n) % n));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, n]);

  const cur = open === null ? null : items[open];

  return (
    <>
      <ul
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain px-[var(--gutter)] pb-12 scroll-px-[var(--gutter)] [scrollbar-width:thin] md:gap-6"
        aria-label={`${name} screens`}
      >
        {items.map((m, i) => (
          <li key={m.src} className="shrink-0 snap-start">
            <button
              type="button"
              onClick={() => setOpen(i)}
              data-cursor="view"
              data-cursor-label="View"
              aria-label={`View larger: ${m.alt}`}
              className="av-frame group/frame relative block h-[220px] overflow-hidden rounded-[var(--r-frame)] bg-wall-2 shadow-[0_1px_0_rgb(20_19_17/.08),0_18px_40px_-18px_rgb(20_19_17/.35)] in-data-[lights=off]:shadow-none in-data-[lights=off]:ring-1 in-data-[lights=off]:ring-line md:h-[380px]"
              style={{ aspectRatio: `${m.w ?? 16}/${m.h ?? 10}` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={m.src}
                alt=""
                width={m.w ?? 1600}
                height={m.h ?? 1000}
                loading="lazy"
                decoding="async"
                className="av-frame-img absolute inset-0 h-full w-full object-cover"
              />
            </button>
          </li>
        ))}
      </ul>

      <Dialog open={open !== null} onClose={() => setOpen(null)} label={open === null ? "Photo" : `Photo ${open + 1} of ${n}`} variant="lightbox">
        {cur && (
          <div className="flex h-full flex-col items-center justify-center gap-5 px-[var(--gutter)] pb-6 pt-20" data-testid="lightbox">
            <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={cur.src}
                src={cur.src}
                alt={cur.alt}
                width={cur.w ?? 1600}
                height={cur.h ?? 1000}
                decoding="async"
                className="max-h-full max-w-full rounded-[var(--r-frame)] object-contain"
              />
            </div>
            <div className="flex w-full max-w-3xl items-center justify-between gap-4">
              {n > 1 ? (
                <button
                  type="button"
                  onClick={() => go(-1)}
                  aria-label="Previous photo"
                  data-cursor="link"
                  className="grid size-11 shrink-0 place-items-center rounded-full border border-line text-ink transition-colors hover:bg-ink hover:text-wall"
                >
                  <ChevronLeft aria-hidden size={20} />
                </button>
              ) : (
                <span className="size-11" />
              )}
              <p className="min-w-0 text-center text-[15px] leading-[22px] text-ink-2">
                <span className="label mr-3 text-ink-3">
                  {open !== null && open + 1} / {n}
                </span>
                {cur.alt}
              </p>
              {n > 1 ? (
                <button
                  type="button"
                  onClick={() => go(1)}
                  aria-label="Next photo"
                  data-cursor="link"
                  data-autofocus
                  className="grid size-11 shrink-0 place-items-center rounded-full border border-line text-ink transition-colors hover:bg-ink hover:text-wall"
                >
                  <ChevronRight aria-hidden size={20} />
                </button>
              ) : (
                <span className="size-11" />
              )}
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
