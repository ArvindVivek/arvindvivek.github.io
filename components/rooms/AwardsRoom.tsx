// 06 Awards: a wall of drawn medals, filterable by category (DESIGN.md §4).
import type { AwardView } from "@/lib/content";
import RoomHeader from "@/components/ui/RoomHeader";
import AwardsGrid from "@/components/honors/AwardsGrid";

export default function AwardsRoom({ items, firsts }: { items: AwardView[]; firsts: number }) {
  return (
    <section id="awards" aria-labelledby="awards-title" data-room="06" className="room">
      <div className="container-x">
        <RoomHeader id="awards" title="Awards" stat={`${items.length} awards, ${firsts} first places`} />
        <AwardsGrid items={items} />
      </div>
    </section>
  );
}
