// Room opener (DESIGN.md §4): serif number, rising title, right-aligned mono stat, faint ceiling light.
// The title gets id `${id}-title`; rooms use <section id={id} aria-labelledby={`${id}-title`}>.
import { ROOMS, type RoomHeaderProps } from "@/lib/contracts";
import SplitReveal from "./SplitReveal";

export default function RoomHeader({ id, title, stat }: RoomHeaderProps) {
  const no = ROOMS.find((r) => r.id === id)?.no ?? "";
  return (
    <header className="relative mb-12 md:mb-16">
      {/* Ceiling light: a soft cone falling from above the header. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-[var(--room-pad)] -z-10 h-[calc(var(--room-pad)+120%)] [mask-image:linear-gradient(to_bottom,transparent,black_35%)] bg-[radial-gradient(ellipse_50%_100%_at_50%_-10%,rgb(255_255_255/.75),transparent_70%)] in-data-[lights=off]:bg-[radial-gradient(ellipse_50%_100%_at_50%_-10%,rgb(255_226_176/.07),transparent_70%)]"
      />
      <div className="flex items-end justify-between gap-6 border-b border-line pb-5">
        <div className="min-w-0">
          <p aria-hidden className="mb-2 font-serif text-[clamp(28px,3vw,44px)] italic leading-none text-ink-3">
            {no}
          </p>
          <SplitReveal as="h2" id={`${id}-title`} text={title} className="room-title text-ink" />
        </div>
        {stat && <p className="label shrink-0 pb-2 text-right text-ink-3">{stat}</p>}
      </div>
    </header>
  );
}
