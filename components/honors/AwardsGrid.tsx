"use client";
// Awards wall: category chips, a grid of medals, and a dialog with the full award.
import { useMemo, useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import clsx from "clsx";
import type { AwardView } from "@/lib/content";
import FilterChips from "@/components/ui/FilterChips";
import Dialog from "@/components/ui/Dialog";
import Tilt from "@/components/ui/Tilt";
import LinkButton from "@/components/ui/LinkButton";
import { revealOnce } from "@/components/ui/Reveal";
import { prefersReduced, inViewportNow, useIsoLayoutEffect, DUR } from "@/lib/motion";
import Medal, { CATEGORY_ICONS } from "./Medal";

const ALL = "all";
const STAGGER = 0.035; // 35ms between neighbors (DESIGN.md §4 06)

function MedalButton({ award, index, onOpen }: { award: AwardView; index: number; onOpen: (a: AwardView) => void }) {
  const ref = useRef<HTMLLIElement>(null);
  const sheen = useRef<HTMLSpanElement>(null);

  // Entry: drops 40px with a -8deg turn, once. Already on screen at mount (e.g. after a filter): shown as-is.
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || inViewportNow(el)) return;
    if (prefersReduced()) return revealOnce(el, { opacity: 0 }, { opacity: 1, duration: DUR.reducedFade, ease: "none" });
    return revealOnce(
      el,
      { opacity: 0, y: -40, rotation: -8 },
      { opacity: 1, y: 0, rotation: 0, duration: 0.7, ease: "back.out(1.6)", delay: (index % 6) * STAGGER },
    );
  }, [index]);

  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const s = sheen.current;
    if (!s || e.pointerType !== "mouse") return;
    const b = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * 100;
    const y = ((e.clientY - b.top) / b.height) * 100;
    s.style.setProperty("--mx", `${x}%`);
    s.style.setProperty("--my", `${y}%`);
    s.style.setProperty("--a", `${Math.round(x * 3.6)}deg`);
  };

  // The medal already states the place, so "1st Place, " is dropped from the title; the caption is dropped when it repeats the title.
  const title = award.title.replace(/^(1st|2nd|3rd)\s+Place,\s+/i, "");
  const showEvent = !title.toLowerCase().includes(award.event.toLowerCase());

  return (
    <li ref={ref} className="flex min-w-0 flex-col items-center text-center">
      <button
        type="button"
        onClick={() => onOpen(award)}
        onPointerMove={onMove}
        data-cursor="view"
        data-cursor-label="Open"
        aria-label={`${award.title}, ${award.event}${award.year ? `, ${award.year}` : ""}. Open details`}
        aria-haspopup="dialog"
        className="group flex w-full flex-col items-center gap-3 rounded-[var(--r-card)] p-2 outline-offset-4"
      >
        <Tilt max={12} className="relative">
          <span
            className="relative block rounded-full drop-shadow-[0_14px_14px_rgb(20_19_17/.28)] in-data-[lights=off]:drop-shadow-[0_0_18px_rgb(255_226_176/.12)] max-md:[&_svg]:size-[88px]"
          >
            <Medal finish={award.finish} category={award.category} year={award.year} label={award.placementLabel} />
            <span
              ref={sheen}
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-full opacity-0 mix-blend-soft-light transition-opacity duration-[160ms] group-hover:opacity-100 group-focus-visible:opacity-100"
              style={{
                background:
                  "conic-gradient(from var(--a,0deg) at var(--mx,30%) var(--my,25%), transparent 0deg, rgb(255 255 255/.95) 40deg, transparent 90deg, rgb(255 255 255/.6) 200deg, transparent 260deg)",
              }}
            />
          </span>
        </Tilt>
        <span className="line-clamp-2 min-w-0 max-w-full [overflow-wrap:anywhere] text-[15px] font-semibold leading-[1.3] text-ink max-md:text-[13px]">
          {title}
        </span>
        {/* Event caption wraps freely; skipped when the title already says it. */}
        {showEvent && (
          <span className="-mt-1 min-w-0 max-w-full font-mono [overflow-wrap:anywhere] text-[12px] leading-4 tracking-[.04em] text-ink-3 md:uppercase md:tracking-[.08em]">{award.event}</span>
        )}
      </button>
    </li>
  );
}

export default function AwardsGrid({ items }: { items: AwardView[] }) {
  const [cat, setCat] = useState(ALL);
  const [open, setOpen] = useState<AwardView | null>(null);

  const options = useMemo(() => {
    const seen = new Map<string, { label: string; count: number }>();
    for (const a of items) {
      const cur = seen.get(a.category);
      seen.set(a.category, { label: a.categoryLabel, count: (cur?.count ?? 0) + 1 });
    }
    return [
      { value: ALL, label: "All", count: items.length },
      ...[...seen.entries()].sort((a, b) => b[1].count - a[1].count).map(([value, v]) => ({ value, label: v.label, count: v.count })),
    ];
  }, [items]);

  const shown = cat === ALL ? items : items.filter((a) => a.category === cat);
  const Icon = open ? CATEGORY_ICONS[open.category] : null;

  return (
    <>
      <FilterChips options={options} value={cat} onChange={setCat} label="Filter awards by category" className="mb-10" />
      <ul data-testid="award-grid" className="grid grid-cols-3 gap-x-3 gap-y-8 md:gap-x-6 md:gap-y-12 lg:grid-cols-6">
        {shown.map((a, i) => (
          <MedalButton key={a.id} award={a} index={i} onOpen={setOpen} />
        ))}
      </ul>
      <Dialog open={!!open} onClose={() => setOpen(null)} label={open?.title ?? "Award"}>
        {open && (
          <div className="flex flex-col gap-5 pt-2">
            <div className="flex items-center gap-5">
              <Medal finish={open.finish} category={open.category} year={open.year} label={open.placementLabel} size={96} className="shrink-0 drop-shadow-[0_10px_12px_rgb(20_19_17/.3)]" />
              <div className="min-w-0 pr-10">
                <p className="label flex items-center gap-2 text-ink-3">
                  {Icon && <Icon size={14} aria-hidden />}
                  {open.categoryLabel}
                </p>
                <h3 className="mt-1 text-[22px] font-[650] leading-[26px] text-ink">{open.title}</h3>
              </div>
            </div>
            <dl className={clsx("grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 border-y border-line py-4 text-[15px]")}>
              <dt className="label text-ink-3">Event</dt>
              <dd className="text-ink">{open.event}</dd>
              <dt className="label text-ink-3">Given by</dt>
              <dd className="text-ink">{open.org}</dd>
              {open.date && (
                <>
                  <dt className="label text-ink-3">Date</dt>
                  <dd className="text-ink">{formatDate(open.date)}</dd>
                </>
              )}
              <dt className="label text-ink-3">Result</dt>
              <dd className="text-ink">{open.placementLabel}</dd>
            </dl>
            <p className="max-w-[62ch] text-ink-2">{open.description}</p>
            {open.link && (
              <div>
                <LinkButton href={open.link} variant="outline" icon={<ExternalLink size={16} aria-hidden />}>
                  See the announcement
                </LinkButton>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function formatDate(d: string): string {
  const [y, m] = d.split("-");
  const mi = Number(m) - 1;
  return MONTHS[mi] ? `${MONTHS[mi]} ${y}` : y;
}
