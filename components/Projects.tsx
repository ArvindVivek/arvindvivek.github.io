"use client";
// Pick a project, see it large. Kitchen Labs picks by app icon, hackathons by a list with tabs.
import { useState } from "react";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import type { ProjectGroup, ProjectView } from "@/lib/content";
import Tabs from "./Tabs";

function Shot({ p, size }: { p: ProjectView; size: string }) {
  const shots = [p.cover, ...p.gallery].filter((m) => m !== null);
  const [i, setI] = useState(0);
  const shot = shots[i];
  return (
    <div>
      <div className={`relative aspect-[16/10] overflow-hidden rounded-2xl ${shot ? "bg-soft" : "bg-c"} ${size}`}>
        {shot ? (
          <Image
            key={shot.src}
            src={shot.src}
            alt={shot.alt}
            fill
            loading="lazy"
            className="object-contain"
            // The small thumbnail shows until the full picture arrives, so a click never flashes empty.
            style={i === 0 && p.thumb ? { backgroundImage: `url(${p.thumb.src})`, backgroundSize: "contain", backgroundPosition: "center", backgroundRepeat: "no-repeat" } : undefined}
          />
        ) : (
          <span aria-hidden className="display absolute inset-x-7 bottom-6 text-[clamp(44px,7vw,104px)] text-white [overflow-wrap:anywhere]">{p.name}</span>
        )}
      </div>
      {shots.length > 1 && (
        <div role="group" aria-label={`Pictures of ${p.name}`} className="mt-2 flex gap-2">
          {shots.map((m, n) => (
            <button key={m.src} type="button" aria-label={`Picture ${n + 1}`} aria-pressed={n === i} onClick={() => setI(n)} className="group flex h-7 w-12 items-center">
              <span className="h-1.5 w-full rounded-full bg-line group-hover:bg-ink-2 group-aria-pressed:bg-c" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** `beside` puts the words to the right of the picture on wide screens, instead of under it. */
function Preview({ p, beside = false }: { p: ProjectView; beside?: boolean }) {
  return (
    <div className={beside ? "lg:grid lg:grid-cols-[minmax(0,1.9fr)_1fr] lg:items-center lg:gap-10" : ""}>
      <Shot p={p} size={beside ? "lg:max-w-[calc((100svh-19rem)*1.6)]" : "lg:max-w-[calc((100svh-26rem)*1.6)]"} />
      <div className={beside ? "mt-2 lg:space-y-3" : "mt-2 lg:grid lg:grid-cols-[1fr_1.4fr] lg:gap-8"}>
        <div>
          <h3 className="display text-[32px]">{p.name}</h3>
          <p className="mt-1 text-[15px] font-semibold text-c">{p.award ?? ([p.note, p.when].filter(Boolean).join(", ") || p.tagline)}</p>
        </div>
        <div>
          <p className="mt-2 text-[15px] text-ink-2 lg:mt-0">{p.description}</p>
          <ul className="mt-1 flex flex-wrap gap-x-4">
            {p.links.map((l) => (
              <li key={l.href}>
                <a href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1 font-semibold text-c hover:underline">
                  {l.label} <ArrowUpRight size={17} aria-hidden /><span className="sr-only">for {p.name} (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export function AppPicker({ apps }: { apps: ProjectView[] }) {
  const [slug, setSlug] = useState(apps[0].slug);
  return (
    <div>
      <ul className="mb-5 grid grid-cols-4 gap-y-3 lg:grid-cols-8">
        {apps.map((a) => (
          <li key={a.slug}>
            <button type="button" aria-pressed={a.slug === slug} onClick={() => setSlug(a.slug)} className="group flex w-full flex-col items-center gap-1.5">
              <Image src={a.icon!.src} alt="" width={64} height={64} className="size-14 rounded-2xl outline-offset-2 group-hover:outline-2 group-hover:outline-line group-aria-pressed:outline-3 group-aria-pressed:outline-c lg:size-16" />
              <span className="text-[13.5px] font-semibold text-ink-2 group-aria-pressed:text-c">{a.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <Preview key={slug} p={apps.find((a) => a.slug === slug)!} beside />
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
