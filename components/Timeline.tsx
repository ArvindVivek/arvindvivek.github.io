"use client";
// Bars on a year axis. Clicking a row shows its details: beside the chart on wide screens, under the
// row on phones.
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { TimelineGroup, TimelineItem } from "@/lib/content";
import Logo from "./Logo";
import Tabs from "./Tabs";

function Details({ item }: { item: TimelineItem }) {
  return (
    <div>
      <div className="hidden items-center gap-4 lg:flex">
        <Logo src={item.logo} name={item.title} size={72} />
        <div className="min-w-0">
          <h3 className="display text-[30px] leading-none">{item.title}</h3>
          {item.meta && <p className="mt-1.5 text-[15px] text-ink-2">{item.meta}</p>}
        </div>
      </div>
      {item.blocks.map((b, i) => (
        <div key={i} className="lg:mt-4">
          <h4 className="text-[18px] font-bold leading-snug">{b.heading}</h4>
          <p className={`text-[15px] text-c ${b.when === item.label ? "hidden lg:block" : ""}`}>{b.when}</p>
          {b.text && <p className="mt-1.5 text-[15px] text-ink-2">{b.text}</p>}
          {b.bullets.length > 0 && (
            <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-[14px] leading-[1.45] text-ink-2 marker:text-c">
              {b.bullets.map((t) => <li key={t}>{t}</li>)}
            </ul>
          )}
        </div>
      ))}
      {item.courses.length > 0 && (
        <div className="mt-4">
          <h4 className="text-[15px] font-bold">Courses</h4>
          <ul className="mt-1 text-[13.5px] leading-[1.5] text-ink-2 lg:columns-2 lg:gap-6">
            {item.courses.map((c) => <li key={c} className="break-inside-avoid pb-1">{c}</li>)}
          </ul>
        </div>
      )}
      {item.href && (
        <a href={item.href} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex h-10 items-center gap-1 font-semibold text-c hover:underline">
          Website <ArrowUpRight size={17} aria-hidden /><span className="sr-only">of {item.title} (opens in a new tab)</span>
        </a>
      )}
    </div>
  );
}

export default function Timeline({ groups, name }: { groups: TimelineGroup[]; name: string }) {
  const [g, setG] = useState(0);
  const items = groups[g].items;
  const [id, setId] = useState(items[0].id);
  const item = items.find((i) => i.id === id) ?? items[0];

  const first = Math.floor(Math.min(...items.map((i) => i.start)));
  const last = Math.ceil(Math.max(...items.map((i) => i.end)));
  const years = Array.from({ length: last - first }, (_, i) => first + i);
  const pct = (y: number) => `${((y - first) / (last - first)) * 100}%`;
  const cols = "lg:grid lg:grid-cols-[minmax(0,15rem)_1fr] lg:items-center lg:gap-4";

  return (
    <div>
      {groups.length > 1 && (
        <Tabs name={name} labels={groups.map((x) => x.label)} value={g} onChange={(i) => { setG(i); setId(groups[i].items[0].id); }} />
      )}
      <div className="mt-5 lg:grid lg:h-[min(45rem,calc(100svh-12rem))] lg:grid-cols-[1fr_1.15fr] short:mt-3 short:h-[calc(100svh-9.5rem)] lg:gap-8">
        <div className="flex min-h-0 flex-col">
          <div aria-hidden className={`hidden lg:px-2 ${cols}`}>
            <span />
            <div className="flex border-b border-line pb-1 text-[13px] text-ink-2">
              {years.map((y) => <span key={y} className="flex-1 overflow-visible whitespace-nowrap">{years.length > 9 ? `’${String(y).slice(2)}` : y}</span>)}
            </div>
          </div>
          <ul className="flex min-h-0 flex-1 flex-col">
            {items.map((i) => {
              const on = i.id === item.id;
              return (
                <li key={i.id} className="border-b border-line lg:min-h-0 lg:max-h-24 lg:flex-1">
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setId(i.id)}
                    className={`group w-full rounded-lg py-2.5 text-left lg:h-full lg:px-2 lg:py-0 ${cols} ${on ? "lg:bg-soft" : "hover:bg-soft"}`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Logo src={i.logo} name={i.title} size={36} />
                      <span className="min-w-0">
                        <span className={`block text-[15.5px] font-bold leading-tight ${items.length > 6 ? "lg:truncate" : ""} ${on ? "text-c" : ""}`}>{i.title}</span>
                        <span className="hidden truncate text-[13.5px] text-ink-2 lg:block">{i.blocks[0].heading}</span>
                        <span className="block text-[13.5px] text-ink-2 lg:hidden">{i.label}</span>
                      </span>
                    </span>
                    <span className="relative hidden h-full lg:block">
                      <span
                        style={{ left: pct(i.start), width: `calc(${pct(i.end)} - ${pct(i.start)})` }}
                        className={`absolute top-1/2 h-[min(60%,30px)] min-w-2 -translate-y-1/2 rounded-md bg-c ${on ? "" : "opacity-30 group-hover:opacity-60"}`}
                      />
                    </span>
                  </button>
                  {on && <div className="pb-5 lg:hidden"><Details item={i} /></div>}
                </li>
              );
            })}
          </ul>
        </div>
        <div className="hidden overflow-y-auto rounded-2xl bg-soft px-7 pt-7 after:sticky after:bottom-0 after:block after:h-7 after:bg-linear-to-t after:from-soft lg:block"><Details item={item} /></div>
      </div>
    </div>
  );
}
