// TEMPORARY wave-1 page (Package B test mount). The orchestrator rewrites this file after wave 2
// to render all twelve rooms with the real plaques, buttons and LightSwitch.
import { getEmployers, getProfile, getWall } from "@/lib/content";
import Lobby from "@/components/lobby/Lobby";
import PlaceholderSwitch from "./placeholder-switch";

export default function Home() {
  const p = getProfile();
  const employers = getEmployers().slice(0, 5);
  return (
    <>
      <Lobby profile={p} wall={getWall()}>
        <ul className="flex flex-wrap gap-2" data-testid="lobby-children">
          {employers.map((e) => (
            <li key={e.name} className="label rounded-full border border-line px-3 py-2 text-ink-2">
              {e.name}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <a href="/resume.pdf" className="rounded-full bg-ink px-5 py-3 text-wall">Resume</a>
          <a href={`mailto:${p.email}`} className="rounded-full border border-line px-5 py-3">Email</a>
          <a href={p.links.linkedin} className="rounded-full border border-line px-5 py-3">LinkedIn</a>
          <a href={p.links.github} className="rounded-full border border-line px-5 py-3">GitHub</a>
          <PlaceholderSwitch />
        </div>
      </Lobby>
      <section id="hello" data-room="01" className="container-x room min-h-[150vh]">
        <h2 className="room-title">Hello</h2>
        <p className="wall-text mt-6 max-w-[30ch]">{p.shortBio}</p>
      </section>
    </>
  );
}
