// TEMPORARY wave-1 page (orchestrator). Package B may mount <Lobby> here for its own testing;
// the orchestrator rewrites this file after wave 2 to render all twelve rooms.
import { getProfile } from "@/lib/content";

export default function Home() {
  const p = getProfile();
  return (
    <section className="container-x room">
      <h1 className="room-title">{p.name}</h1>
      <p className="wall-text">{p.headline}</p>
    </section>
  );
}
