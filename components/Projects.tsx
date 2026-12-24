"use client";
// Pick a project, see it large. Projects are picked by app icon, hackathons from a list with tabs.
import { useState } from "react";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import type { ProjectGroup, ProjectView } from "@/lib/content";
import LinkButton from "./LinkButton";
import Slides from "./Slides";
import Tabs from "./Tabs";

/** `beside` puts the words to the right of the picture on wide screens, instead of under it. */
function Preview({ p, beside = false }: { p: ProjectView; beside?: boolean }) {
  return (
    <div className={beside ? "lg:grid lg:grid-cols-[minmax(0,2.3fr)_1fr] lg:items-center lg:gap-12" : ""}>
      <Slides key={p.slug} p={p} size={beside ? "lg:max-w-[calc((100svh-19rem)*1.6)]" : "lg:max-w-[calc((100svh-29rem)*1.6)]"} />
      <div className={beside ? "mt-2 lg:space-y-3" : "mt-2 lg:grid lg:grid-cols-[1fr_1.4fr] lg:gap-8"}>
        <div>
          <h3 className="display text-[32px]">{p.name}</h3>
          <p className="mt-1 text-[15px] font-semibold text-mark">{p.award ?? ([p.note, p.when].filter(Boolean).join(", ") || p.tagline)}</p>
        </div>
        <div>
          <p className="mt-2 text-[15px] text-ink-2 lg:mt-0">{p.description}</p>
          <ul className="mt-3 flex flex-wrap gap-2 short:mt-2">
            {p.links.map((l, i) => (
              <li key={l.href}><LinkButton href={l.href} about={`for ${p.name}`} outline={i > 0}>{l.label}</LinkButton></li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

const MORE = "more";

/** The rest of the studio's apps as cards that lead to Kitchen Labs. */
function MoreApps({ apps, studio }: { apps: ProjectView[]; studio: string }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {apps.map((a) => (
        <li key={a.slug}>
          <a href={a.links.find((l) => l.kind === "other")?.href ?? studio} target="_blank" rel="noopener noreferrer" className="group flex h-full items-center gap-3.5 rounded-2xl border-2 border-line bg-page p-3.5 hover:border-mark lg:flex-col lg:items-stretch lg:gap-3 lg:p-3">
            <span className="relative hidden h-[clamp(100px,calc((100svh-31rem)/2),230px)] overflow-hidden rounded-xl bg-soft lg:block">
              <Image src={(a.thumb ?? a.cover!).src} alt="" fill loading="lazy" className="object-cover object-top" />
            </span>
            <span className="flex min-w-0 flex-1 items-center gap-3">
              <Image src={a.icon!.src} alt="" width={48} height={48} className="size-12 rounded-xl" />
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-bold leading-tight">{a.name}{a.note && <span className="ml-2 text-[13px] font-semibold text-mark">{a.note}</span>}</span>
                <span className="block text-[14px] leading-snug text-ink-2">{a.tagline}</span>
              </span>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-c text-white"><ArrowUpRight size={19} strokeWidth={2.5} aria-hidden /></span>
            </span>
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </li>
      ))}
      <li>
        <a href={studio} target="_blank" rel="noopener noreferrer" className="group flex h-full flex-col items-center justify-center gap-5 rounded-2xl bg-c p-6 text-center text-white short:gap-3 short:p-3">
          <span className="display text-[44px] lg:text-[52px] short:text-[40px]">All apps<br />and games</span>
          <span className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-5 text-[17px] font-bold text-c group-hover:bg-night group-hover:text-white">See Kitchen Labs <ArrowUpRight size={20} strokeWidth={2.5} aria-hidden /></span>
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </li>
    </ul>
  );
}

export function AppPicker({ featured, more, studio }: { featured: ProjectView[]; more: ProjectView[]; studio: string }) {
  const [slug, setSlug] = useState(featured[0].slug);
  const p = featured.find((a) => a.slug === slug);
  const tile = "group flex w-full flex-col items-center gap-1.5 rounded-2xl border-2 border-line bg-page p-2 hover:border-mark aria-pressed:border-mark aria-pressed:bg-c aria-pressed:text-white lg:flex-row lg:gap-3 lg:p-2.5";
  const name = "text-[12px] font-bold lg:text-[17px]";
  return (
    <div>
      <ul className="mb-5 grid grid-cols-5 gap-1.5 short:mb-3 lg:gap-3">
        {featured.map((a) => (
          <li key={a.slug}>
            <button type="button" aria-pressed={a.slug === slug} onClick={() => setSlug(a.slug)} className={tile}>
              <Image src={a.icon!.src} alt="" width={56} height={56} className="size-11 rounded-xl lg:size-12" />
              <span className={name}>{a.name}</span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" aria-pressed={slug === MORE} onClick={() => setSlug(MORE)} className={tile}>
            <span className="grid size-11 grid-cols-2 gap-1 lg:size-12">
              {more.slice(0, 4).map((a) => <Image key={a.slug} src={a.icon!.src} alt="" width={24} height={24} className="size-full rounded-md" />)}
            </span>
            <span className={name}>More</span>
          </button>
        </li>
      </ul>
      {p ? <Preview key={slug} p={p} beside /> : <MoreApps apps={more} studio={studio} />}
    </div>
  );
}

export function HackathonPicker({ groups }: { groups: ProjectGroup[] }) {
  const [g, setG] = useState(0);
  const items = groups[g].items;
  const [slug, setSlug] = useState(items[0].slug);
  const p = items.find((x) => x.slug === slug) ?? items[0];
  return (
    <div>
      <Tabs name="Hackathon projects" labels={groups.map((x) => x.label)} value={g} onChange={(i) => { setG(i); setSlug(groups[i].items[0].slug); }} />
      <div className="mt-5 lg:grid lg:grid-cols-[17rem_1fr] short:mt-3 lg:gap-8">
        <ul className="lg:max-h-[calc(100svh-15rem)] lg:overflow-y-auto">
          {items.map((x) => {
            const on = x.slug === p.slug;
            return (
              <li key={x.slug} className="border-b border-line">
                <button type="button" aria-pressed={on} onClick={() => setSlug(x.slug)} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-1 text-left hover:bg-soft aria-pressed:bg-c aria-pressed:text-white lg:min-h-9">
                  <span className="min-w-0 flex-1 truncate text-[15.5px] font-semibold">{x.name}</span>
                  <span className={`shrink-0 text-[13px] ${on ? "" : "text-ink-2"}`}>{x.when}</span>
                </button>
                {on && <div className="pb-4 pt-2 lg:hidden"><Preview p={x} /></div>}
              </li>
            );
          })}
        </ul>
        <div className="hidden lg:block"><Preview key={p.slug} p={p} /></div>
      </div>
    </div>
  );
}
