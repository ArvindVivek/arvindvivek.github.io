"use client";
import { useState } from "react";
import type { SkillGroupView, TimelineItem } from "@/lib/content";
import Tabs from "./Tabs";
import Timeline from "./Timeline";

export default function Education({ schools, skills, languages }: { schools: TimelineItem[]; skills: SkillGroupView[]; languages: { name: string; level: string }[] }) {
  const [tab, setTab] = useState(0);
  return (
    <div>
      <Tabs name="Education and skills" labels={["Schools", "Skills"]} value={tab} onChange={setTab} />
      {tab === 0 ? (
        <Timeline name="Schools" groups={[{ label: "Schools", items: schools }]} />
      ) : (
        <div className="mt-6 grid gap-x-10 gap-y-6 short:mt-4 short:gap-y-4 lg:grid-cols-2">
          {skills.map((s) => (
            <div key={s.group}>
              <h3 className="text-[17px] font-bold text-mark">{s.group}</h3>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {s.items.map((i) => (
                  <li key={i.name} className="flex items-center gap-1.5 rounded-lg bg-soft px-2.5 py-1 text-[14px]">
                    {i.icon && <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-mark"><path d={i.icon.path} /></svg>}
                    {i.name}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <h3 className="text-[17px] font-bold text-mark">Spoken languages</h3>
            <p className="mt-2 text-[15px] text-ink-2">{languages.map((l) => `${l.name} (${l.level.toLowerCase()})`).join(", ")}</p>
          </div>
        </div>
      )}
    </div>
  );
}
