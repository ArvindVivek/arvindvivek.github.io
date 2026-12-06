// Room 02: featured entries as a sticky stack of panels, the rest as a grouped two-column ledger.
import type { ExperienceView } from "@/lib/content";
import Reveal from "@/components/ui/Reveal";
import RoomHeader from "@/components/ui/RoomHeader";
import LedgerRow from "@/components/record/LedgerRow";
import StackPanel from "@/components/record/StackPanel";

export interface ExperienceRoomProps {
  featured: ExperienceView[];
  groups: { label: string; items: ExperienceView[] }[];
}

export default function ExperienceRoom({ featured, groups }: ExperienceRoomProps) {
  const total = featured.length + groups.reduce((n, g) => n + g.items.length, 0);
  return (
    <section id="experience" aria-labelledby="experience-title" data-room="02" className="room">
      <div className="container-x">
        <RoomHeader id="experience" title="Experience" stat={`${total} roles`} />

        <div data-exp-stack>
          {featured.map((e, i) => (
            <StackPanel key={e.id} entry={e} index={i} isLast={i === featured.length - 1} />
          ))}
        </div>

        <div className="mt-24 space-y-14 md:mt-32">
          {groups.map((g) => (
            <div key={g.label}>
              <h3 className="label mb-5 flex items-center gap-4 text-ink-3">
                {g.label}
                <span aria-hidden className="h-px flex-1 bg-line" />
                <span aria-hidden>{String(g.items.length).padStart(2, "0")}</span>
              </h3>
              <ul className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 md:gap-x-6">
                {g.items.map((e, i) => (
                  <li key={e.id}>
                    <Reveal delay={Math.min(i, 7) * 0.06} y={16}>
                      <LedgerRow entry={e} />
                    </Reveal>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
