"use client";
// One row of the Experience ledger: plaque, org, title, years. The whole row is a button that
// opens the summary and highlights in place.
import { useId, useState } from "react";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import type { ExperienceView, Range } from "@/lib/content";
import LogoPlaque from "@/components/ui/LogoPlaque";
import Collapse, { Highlights } from "./Collapse";

/** "2021 to 2023", "2024 to now", or the full label when years are unknown. */
export function years(r: Range): string {
  if (r.startYear == null) return r.label;
  const end = r.present ? "now" : r.endYear;
  return end == null || end === r.startYear ? `${r.startYear}` : `${r.startYear} to ${end}`;
}

export interface LedgerRowProps {
  entry: ExperienceView;
}

export default function LedgerRow({ entry }: LedgerRowProps) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const multi = entry.roles.length > 1;
  return (
    <div
      data-ledger-row
      data-accent={entry.accent}
      className="rounded-[14px] border border-line bg-wall-2 transition-colors duration-[160ms] hover:border-ink-3"
    >
      <button
        type="button"
        id={`${uid}-btn`}
        aria-expanded={open}
        aria-controls={`${uid}-region`}
        data-cursor="link"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-4 rounded-[14px] p-4 text-left"
      >
        <span aria-hidden className="shrink-0">
          <LogoPlaque src={entry.logo} name={entry.org} size="sm" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-semibold leading-6">{entry.org}</span>
          <span className="block truncate text-[14px] leading-5 text-ink-2">{entry.roles[0].title}</span>
          <span className="label mt-1 block text-ink-3 sm:hidden">{years(entry.range)}</span>
        </span>
        <span className="label hidden shrink-0 text-ink-3 sm:block">{years(entry.range)}</span>
        <ChevronDown size={18} aria-hidden className={clsx("shrink-0 text-ink-3 transition-transform duration-[420ms]", open && "rotate-180")} />
      </button>
      <Collapse open={open} id={`${uid}-region`} labelledBy={`${uid}-btn`}>
        <div className="space-y-5 px-4 pb-5 pt-1 md:pl-[72px]">
          {entry.roles.map((r, i) => (
            <div key={r.title + i} className="space-y-3">
              {multi && (
                <p className="text-[15px] font-semibold">
                  {r.title} <span className="label ml-1 font-normal text-ink-3">{years(entry.roleRanges[i] ?? entry.range)}</span>
                </p>
              )}
              <p className="text-[15px] leading-6 text-ink-2">{r.summary}</p>
              <Highlights items={r.highlights} accent={entry.accent} className="text-[15px] leading-6" />
            </div>
          ))}
          <p className="label text-ink-3">{entry.location}</p>
        </div>
      </Collapse>
    </div>
  );
}
