// Room 08: the first entry as a wide panel, the rest as small cards.
import { formatRange } from "@/lib/content";
import type { Education } from "@/lib/content-types";
import Chip from "@/components/ui/Chip";
import LogoPlaque from "@/components/ui/LogoPlaque";
import Reveal from "@/components/ui/Reveal";
import RoomHeader from "@/components/ui/RoomHeader";
import CourseChips from "@/components/record/CourseChips";
import { Highlights } from "@/components/record/Collapse";

export default function EducationRoom({ items }: { items: Education[] }) {
  const [main, ...rest] = items;
  if (!main) return null;
  return (
    <section id="education" aria-labelledby="education-title" data-room="08" className="room">
      <div className="container-x">
        <RoomHeader id="education" title="Education" stat={`${items.length} schools`} />

        <Reveal>
          <article className="grid grid-cols-1 gap-8 rounded-[20px] border border-line bg-wall-2 p-6 md:grid-cols-12 md:gap-x-6 md:p-12">
            <div className="md:col-span-8">
              <div className="flex items-start gap-5">
                <LogoPlaque src={main.logo} name={main.school} size="lg" />
                <div className="min-w-0">
                  <h3 className="text-[clamp(26px,3vw,44px)] font-bold leading-[1.02] [font-variation-settings:'wdth'_80]">
                    {main.school}
                  </h3>
                  <p className="mt-2 text-[17px] text-ink-2">
                    {main.degree}, {main.field}
                  </p>
                  <p className="label mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-ink-3">
                    {formatRange(main.start, main.end).label}
                    {main.gpa && <Chip className="normal-case">GPA {main.gpa}</Chip>}
                  </p>
                </div>
              </div>
              <Highlights items={main.highlights} accent="var(--signal)" className="mt-8 max-w-[62ch]" />
            </div>
            {main.coursework.length > 0 && (
              <div className="md:col-span-4">
                <p className="label mb-4 text-ink-3">Coursework</p>
                <CourseChips items={main.coursework} />
              </div>
            )}
          </article>
        </Reveal>

        <ul className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((e, i) => (
            <li key={e.id}>
              <Reveal delay={Math.min(i, 7) * 0.06} y={16} className="h-full">
                <article className="flex h-full gap-4 rounded-[14px] border border-line bg-wall-2 p-5">
                  <LogoPlaque src={e.logo} name={e.school} size="md" />
                  <div className="min-w-0">
                    <h3 className="text-[19px] font-semibold leading-6">{e.school}</h3>
                    <p className="mt-1 text-[15px] leading-6 text-ink-2">{e.field || e.degree}</p>
                    <p className="label mt-3 text-ink-3">
                      {formatRange(e.start, e.end).label}
                      {e.gpa && (
                        <>
                          {" "}
                          <span aria-hidden>·</span> GPA {e.gpa}
                        </>
                      )}
                    </p>
                  </div>
                </article>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
