// Room 10: volunteer cards (two columns) and the languages as three large words.
import type { VolunteerView } from "@/lib/content";
import type { Profile } from "@/lib/content-types";
import LogoPlaque from "@/components/ui/LogoPlaque";
import Reveal from "@/components/ui/Reveal";
import RoomHeader from "@/components/ui/RoomHeader";

export interface BeyondRoomProps {
  volunteer: VolunteerView[];
  languages: Profile["languages"];
}

export default function BeyondRoom({ volunteer, languages }: BeyondRoomProps) {
  return (
    <section id="beyond" aria-labelledby="beyond-title" data-room="10" className="room">
      <div className="container-x">
        <RoomHeader id="beyond" title="Beyond work" stat={`${volunteer.length} roles`} />

        <ul className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {volunteer.map((v, i) => (
            <li key={v.id}>
              <Reveal delay={Math.min(i, 7) * 0.06} y={16} className="h-full">
                <article className="flex h-full gap-5 rounded-[14px] border border-line bg-wall-2 p-6">
                  <LogoPlaque src={v.logo} name={v.org} size="md" />
                  <div className="min-w-0">
                    <h3 className="text-[22px] font-semibold leading-[26px]">{v.org}</h3>
                    <p className="mt-1 text-[16px] text-ink-2">{v.role}</p>
                    <p className="label mt-2 text-ink-3">{v.range.label}</p>
                    <p className="mt-4 text-ink-2">{v.summary}</p>
                  </div>
                </article>
              </Reveal>
            </li>
          ))}
        </ul>

        <div className="mt-24 md:mt-32">
          <h3 className="label mb-8 flex items-center gap-4 text-ink-3">
            Languages
            <span aria-hidden className="h-px flex-1 bg-line" />
          </h3>
          <ul className="flex flex-wrap gap-x-[clamp(32px,5vw,80px)] gap-y-8">
            {languages.map((l, i) => (
              <li key={l.name}>
                <Reveal delay={Math.min(i, 7) * 0.06}>
                  <p className="room-title">{l.name}</p>
                  <p className="label mt-3 text-ink-3">{l.level}</p>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
