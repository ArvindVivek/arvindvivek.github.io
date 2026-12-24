"use client";
import { useState } from "react";
import type { HonorGroup, HonorView } from "@/lib/content";
import Logo from "./Logo";
import Tabs from "./Tabs";

function Honor({ h }: { h: HonorView }) {
  const inner = (
    <>
      {h.mark ? <span className={`display block ${h.top ? "text-[40px]" : "text-[24px]"}`}>{h.mark}</span> : <Logo src={h.image} name={h.title} size={44} />}
      <span className="min-w-0">
        <span className="line-clamp-3 text-[14.5px] font-semibold leading-snug">{h.title}</span>
        <span className={`block text-[13.5px] ${h.top ? "text-white/85" : "text-ink-2"}`}>{h.sub}</span>
      </span>
    </>
  );
  const cls = h.top ? "flex h-full flex-col justify-between gap-3 rounded-2xl bg-c p-4 text-white" : h.mark ? "flex h-full flex-col justify-between gap-2 rounded-xl bg-soft p-3.5 short:p-2.5" : "flex h-full items-center gap-3 rounded-xl bg-soft px-3 py-2";
  return h.href ? <a href={h.href} target="_blank" rel="noopener noreferrer" className={`${cls} hover:underline`}>{inner}</a> : <div className={cls}>{inner}</div>;
}

export default function Honors({ groups }: { groups: HonorGroup[] }) {
  const [g, setG] = useState(0);
  const { items, label } = groups[g];
  const cols = label === "Wins" ? "grid-cols-2 lg:grid-cols-4" : items[0].mark ? "grid-cols-2 lg:grid-cols-5" : "lg:grid-cols-3";
  return (
    <div>
      <Tabs name="Awards and certifications" labels={groups.map((x) => x.label)} value={g} onChange={setG} />
      <ul className={`mt-5 short:mt-3 grid gap-2.5 ${cols}`}>
        {items.map((h) => <li key={h.id}><Honor h={h} /></li>)}
      </ul>
    </div>
  );
}
