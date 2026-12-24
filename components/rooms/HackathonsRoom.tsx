// 05 Hackathons (DESIGN.md §4): every hackathon as a rail of lanyard badges. Wins lead, then badges
// with project art, then the rest; newest first inside each group (the input is already newest first).
// Ends in a link to the hackathon gallery site, which shows every entry.
import { ExternalLink } from "lucide-react";
import { getBrand, type HackathonView } from "@/lib/content";
import LinkButton from "@/components/ui/LinkButton";
import RoomHeader from "@/components/ui/RoomHeader";
import Lanyard from "@/components/work/Lanyard";
import LanyardRail from "@/components/work/LanyardRail";

const tier = (h: HackathonView) => (h.won ? 0 : h.projects.some((p) => p.thumb ?? p.cover) ? 1 : 2);

export interface HackathonsRoomProps {
  items: HackathonView[];
  wins: number;
  galleryUrl: string;
}

export default function HackathonsRoom({ items: all, wins, galleryUrl }: HackathonsRoomProps) {
  const devpost = getBrand("devpost");
  const items = [...all].sort((a, b) => tier(a) - tier(b)); // Array.sort is stable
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
      <div className="container-x mt-10 flex flex-col items-start gap-4 md:flex-row md:items-center md:gap-6">
        <p className="text-ink-2">Every hackathon project, with its story and demo, is on Overnight.</p>
        <LinkButton href={galleryUrl} variant="outline" icon={<ExternalLink size={16} aria-hidden />}>
          See the full gallery
        </LinkButton>
      </div>
    </section>
  );
}
