"use client";
// Awards as metal medals with the organizer's logo in the middle, certificates as badge cards. A click turns a card over.
import { useState } from "react";
import Image from "next/image";
import { ArrowUpRight, Award, Flag, Gamepad2, Music, Radio, Trophy, type LucideIcon } from "lucide-react";
import type { HonorGroup, HonorView } from "@/lib/content";
import Tabs from "./Tabs";

// Engraved on the metal (or shown on the card) when the organizer has no usable logo.
const ICONS: Record<string, LucideIcon> = {
  "picoctf-2019": Flag, "retro-hacks-2020": Gamepad2, "certificate-of-merit-piano": Music, "arrl-technician-license": Radio, "open-source-ai-hackathon-12": Trophy,
};

const ART = "size-[clamp(100px,14.5svh,140px)] short:size-[96px]";

function Medal({ h, medal }: { h: HonorView; medal: NonNullable<HonorView["medal"]> }) {
  const Icon = ICONS[h.id] ?? Award;
  // Pictures under /awards/ are cut for the round face; other logos need room around them.
  const cut = h.image?.startsWith("/media/awards/");
  return (
    <span className={`${medal.finish} relative block ${ART}`}>
      <span className="milled absolute inset-0 rounded-full shadow-[0_8px_14px_-5px_rgb(17_19_26/.45)]" />
      <span className="metal absolute inset-[2.5%] rounded-full" />
      <span className={`absolute inset-[12%] flex items-center justify-center overflow-hidden rounded-full shadow-[inset_0_0_0_1px_var(--m3),inset_0_2px_5px_rgb(17_19_26/.35)] ${h.image ? "bg-white" : "plate"}`}>
        {h.image ? (
          <Image src={h.image} alt="" width={120} height={120} className={`size-full object-contain ${cut ? "scale-[.97] rounded-full" : "p-[17%]"}`} />
        ) : (
          <Icon aria-hidden strokeWidth={1.75} className="size-[46%] drop-shadow-[0_1px_0_rgb(255_255_255/.7)]" />
        )}
      </span>
      <span className="plate absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md px-2.5 py-0.5 text-[13px] font-bold leading-[18px] shadow-[0_0_0_1px_var(--m3),0_3px_6px_-2px_rgb(17_19_26/.5)]">{medal.plate}</span>
    </span>
  );
}

function Badge({ h }: { h: HonorView }) {
  const Icon = ICONS[h.id] ?? Award;
  return (
    <span className={`flex items-center justify-center ${ART}`}>
      {h.image ? (
        <Image src={h.image} alt="" width={160} height={160} className={h.image.includes("/badges/") ? "size-full object-contain" : "size-[78%] rounded-xl object-contain"} />
      ) : (
        <Icon aria-hidden strokeWidth={1.5} className="size-[60%] text-c" />
      )}
    </span>
  );
}

const FACE = "face flex flex-col rounded-2xl border border-line bg-white";

function Card({ h }: { h: HonorView }) {
  const [on, setOn] = useState(false);
  return (
    <div className="relative">
      <button type="button" aria-pressed={on} onClick={() => setOn(!on)} className="group block h-[calc(clamp(100px,14.5svh,140px)+112px)] w-full rounded-2xl [perspective:900px] lg:h-[clamp(238px,31svh,310px)]">
        <span className="turn relative block size-full">
          <span className={`${FACE} items-center px-2 pb-3 pt-4 text-center group-hover:border-c short:pt-3`}>
            {h.medal ? <Medal h={h} medal={h.medal} /> : <Badge h={h} />}
            <span className="mt-4 line-clamp-4 text-[14.5px] font-semibold leading-[1.25] short:mt-3.5 short:text-[13.5px]">{h.name}</span>
            <span className="mt-auto text-[13px] text-ink-2">{h.year}</span>
          </span>
          <span aria-hidden={!on} className={`${FACE} overflow-y-auto p-3 text-left text-[13px] leading-[1.35] [transform:rotateY(180deg)]`}>
            <span>{h.detail}</span>
            {h.facts.map(([k, v]) => <span key={k} className="mt-2 block"><span className="block text-ink-2">{k}</span><span className="block break-all font-semibold">{v}</span></span>)}
          </span>
        </span>
      </button>
      {on && h.href && (
        <a href={h.href} target="_blank" rel="noopener noreferrer" className="absolute bottom-1 left-3 inline-flex h-10 items-center gap-1 text-[13.5px] font-semibold text-c hover:underline">
          Project <ArrowUpRight size={15} aria-hidden /><span className="sr-only">for {h.name} (opens in a new tab)</span>
        </a>
      )}
    </div>
  );
}

export default function Honors({ groups, name }: { groups: HonorGroup[]; name: string }) {
  const [g, setG] = useState(0);
  return (
    <div>
      <Tabs name={name} labels={groups.map((x) => x.label)} value={g} onChange={setG} />
      <ul className="mt-5 grid grid-cols-2 gap-2.5 short:mt-3 sm:grid-cols-4 lg:grid-cols-7">
        {groups[g].items.map((h) => <li key={h.id}><Card h={h} /></li>)}
      </ul>
    </div>
  );
}
