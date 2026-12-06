// 05 Hackathons (DESIGN.md §4): every hackathon, newest first, as a rail of lanyard badges.
import { getBrand, type HackathonView } from "@/lib/content";
import RoomHeader from "@/components/ui/RoomHeader";
import Lanyard from "@/components/work/Lanyard";
import LanyardRail from "@/components/work/LanyardRail";

export default function HackathonsRoom({ items, wins }: { items: HackathonView[]; wins: number }) {
  const devpost = getBrand("devpost");
  return (
    <section id="hackathons" aria-labelledby="hackathons-title" data-room="05" className="room overflow-x-clip">
      <div className="container-x">
        <RoomHeader id="hackathons" title="Hackathons" stat={`${items.length} events, ${wins} wins`} />
      </div>
      <LanyardRail>
        {items.map((h) => (
          <Lanyard key={h.id} h={h} devpost={devpost} />
        ))}
      </LanyardRail>
    </section>
  );
}
