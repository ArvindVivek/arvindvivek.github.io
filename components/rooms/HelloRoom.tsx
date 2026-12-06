// Room 01: short bio as wall text, portrait in a Frame, stats, and "More about me".
import type { Profile } from "@/lib/content-types";
import Frame from "@/components/ui/Frame";
import Reveal from "@/components/ui/Reveal";
import RoomHeader from "@/components/ui/RoomHeader";
import SplitReveal from "@/components/ui/SplitReveal";
import MoreAbout from "@/components/record/MoreAbout";
import StatRow from "@/components/record/StatRow";

export default function HelloRoom({ profile }: { profile: Profile }) {
  return (
    <section id="hello" aria-labelledby="hello-title" data-room="01" className="room bg-wall">
      <div className="container-x">
        <RoomHeader id="hello" title="Hello" stat={profile.location} />

        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-x-6">
          <Reveal className="w-[60vw] max-w-[320px] md:order-2 md:col-span-4 md:col-start-9">
            <figure>
              <Frame
                media={{ src: profile.photo, alt: `Portrait of ${profile.name}`, w: 802, h: 849 }}
                fallback={{ name: profile.name, accent: "#E8412A" }}
                ratio="4/5"
                sizes="320px"
                className="[&_img]:object-[50%_30%]"
              />
              <figcaption className="label mt-3 text-ink-3">
                {profile.name} <span aria-hidden>·</span> {profile.location}
              </figcaption>
            </figure>
          </Reveal>

          <div className="md:order-1 md:col-span-7">
            <SplitReveal as="p" by="words" duration={0.9} text={profile.shortBio} className="wall-text text-ink" />
            <div className="mt-8 md:mt-10">
              <StatRow stats={profile.stats} compact />
            </div>
            <MoreAbout text={profile.longBio} />
          </div>
        </div>
      </div>
    </section>
  );
}
