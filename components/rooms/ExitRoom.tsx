// Room 11: Contact. Always night-styled (`.night` resolves the tokens; data-lights="off" on the
// section also selects the night variants of RoomHeader and LightSwitch), even when the page is lit.
import { FileText, ArrowUpRight } from "lucide-react";
import type { WallAtlas, WallTile } from "@/lib/contracts";
import type { Profile } from "@/lib/content-types";
import LinkButton from "@/components/ui/LinkButton";
import RoomHeader from "@/components/ui/RoomHeader";
import { EmailLink, ExitFooter } from "@/components/record/ExitActions";
import ExitStage from "@/components/record/ExitStage";

export interface ExitRoomProps {
  profile: Profile;
  wall: { desktop: WallTile[]; mobile: WallTile[]; atlas: { desktop: WallAtlas; mobile: WallAtlas } | null };
}

export default function ExitRoom({ profile, wall }: ExitRoomProps) {
  const { links } = profile;
  const out = <ArrowUpRight size={16} aria-hidden />;
  return (
    <section
      id="contact"
      aria-labelledby="contact-title"
      data-room="11"
      data-lights="off"
      data-scene="night"
      className="room night relative isolate flex min-h-svh flex-col overflow-hidden bg-wall text-ink"
      style={{ paddingBlock: "var(--room-pad) 0" }}
    >
      <ExitStage wall={wall}>
        <RoomHeader id="contact" title="Say hello." stat={profile.location} />
        <p className="font-serif text-[clamp(28px,3.4vw,48px)] italic leading-[1.1] text-ink-2">
          Closing time. Take a resume on your way out.
        </p>
        <div className="mt-10">
          <EmailLink email={profile.email} />
        </div>
        <div className="mt-10 flex flex-wrap gap-3">
          <LinkButton href="/resume.pdf" icon={<FileText size={16} aria-hidden />} magnetic>
            Resume
          </LinkButton>
          <LinkButton href={links.linkedin} variant="outline" icon={out}>
            LinkedIn
          </LinkButton>
          <LinkButton href={links.github} variant="outline" icon={out}>
            GitHub
          </LinkButton>
          {links.devpost && (
            <LinkButton href={links.devpost} variant="outline" icon={out}>
              Devpost
            </LinkButton>
          )}
          {links.kitchenlabs && (
            <LinkButton href={links.kitchenlabs} variant="outline" icon={out}>
              Kitchen Labs
            </LinkButton>
          )}
        </div>
      </ExitStage>
      <ExitFooter name={profile.name} year={new Date().getFullYear()} />
    </section>
  );
}
