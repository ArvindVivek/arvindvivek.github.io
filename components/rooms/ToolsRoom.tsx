// 09 Tools: a row per group, brand tiles on the right (DESIGN.md §4).
import type { SkillGroupView } from "@/lib/content";
import RoomHeader from "@/components/ui/RoomHeader";
import Reveal from "@/components/ui/Reveal";
import IconTile from "@/components/honors/IconTile";

export default function ToolsRoom({ groups }: { groups: SkillGroupView[] }) {
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  return (
    <section id="tools" aria-labelledby="tools-title" data-room="09" className="room">
      <div className="container-x">
        <RoomHeader id="tools" title="Tools" stat={`${total} tools, ${groups.length} groups`} />
        <div className="flex flex-col">
          {groups.map((g) => (
            <Reveal key={g.group}>
              <div role="group" aria-label={g.group} className="grid gap-5 border-b border-line py-8 first:pt-0 md:grid-cols-[200px_1fr] md:gap-10">
                <h3 className="label pt-1 text-ink-3 md:pt-4">{g.group}</h3>
                <ul className="flex flex-wrap gap-x-2 gap-y-5 md:gap-x-3 md:gap-y-6">
                  {g.items.map((it) => (
                    <IconTile key={it.name} name={it.name} icon={it.icon} />
                  ))}
                </ul>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
