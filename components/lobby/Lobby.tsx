// 00 Lobby (DESIGN.md §4). Server component: the text block is plain server HTML, so the name
// (the LCP) and every child control paint before any client code runs. LobbyStage adds the sticky
// stage, scroll logic and the lazy WebGL wall around it.
import type { Profile } from "@/lib/content-types";
import LobbyStage, { type LobbyWall } from "./LobbyStage";

export interface LobbyProps {
  profile: Profile;
  wall: LobbyWall;
  children?: React.ReactNode;
}

export default function Lobby({ profile, wall, children }: LobbyProps) {
  const [first, ...rest] = profile.name.split(" ");
  // md:-mb-[50vh]: Hello rises into the parted wall just after the name has faded (fade ends at .85),
  // so the lobby exit reveals the next room instead of an empty band.
  return (
    <section id="lobby" data-room="00" aria-labelledby="lobby-title" className="relative h-[160vh] md:-mb-[50vh] md:h-[200vh]">
      <LobbyStage wall={wall}>
        <p className="label text-ink-3">{profile.location}</p>
        <h1
          id="lobby-title"
          className="mt-4 text-[14.2vw] font-[800] uppercase leading-[.86] tracking-[-.02em] text-ink [font-variation-settings:'wdth'_75,'opsz'_96] md:text-[min(11vw,176px)]"
        >
          <span className="block">{first}</span>
          <span className="block">{rest.join(" ")}</span>
        </h1>
        <p className="mt-5 max-w-[30ch] text-[19px] font-medium leading-[26px] text-ink md:mt-6 md:text-[22px] md:leading-[30px]">
          {profile.headline}
        </p>
        {children ? <div className="mt-7 md:mt-8">{children}</div> : null}
      </LobbyStage>
    </section>
  );
}
