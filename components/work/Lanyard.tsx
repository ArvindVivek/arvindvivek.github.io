// One hackathon lanyard badge (DESIGN.md §4 "05"): a 2px strap in the first linked project's accent,
// a 260x360 card with a punch hole, logo plaque, name, date, place, result ribbon (gold for a win),
// up to two linked project thumbnails and a Devpost link. Server-safe; LanyardRail adds the motion.
import type { HackathonView, Icon } from "@/lib/content";
import LogoPlaque from "@/components/ui/LogoPlaque";
import ProjectFrame from "./ProjectFrame";
import Ribbon from "./Ribbon";
import { EXTERNAL, LinkGlyph } from "./ProjectLinks";

export const STRAP = 120; // px of strap above the card; the rail reserves it as top padding

export default function Lanyard({ h, devpost }: { h: HackathonView; devpost: Icon | null }) {
  const strap = h.projects[0]?.accent ?? "var(--ink-3)";
  const meta = [h.dateLabel, h.location].filter(Boolean).join(" · ");
  return (
    <li
      data-badge
      data-testid="lanyard"
      className="relative w-[260px] shrink-0 origin-top snap-center"
      style={{ paddingTop: STRAP }}
      data-accent={h.projects[0]?.accent}
    >
      <span
        aria-hidden
        className="absolute left-1/2 top-0 w-[2px] -translate-x-1/2 [mask-image:linear-gradient(to_bottom,transparent,#000_40%)]"
        style={{ height: STRAP + 18, background: strap }}
      />
      <article
        aria-label={h.name}
        className="relative flex h-[360px] flex-col rounded-[var(--r-card)] border border-line bg-wall-2 p-5 shadow-[0_1px_0_rgb(20_19_17/.06),0_22px_40px_-24px_rgb(20_19_17/.45)] in-data-[lights=off]:shadow-none"
      >
        {/* Punch hole with the strap's clip running through it. */}
        <span aria-hidden className="absolute left-1/2 top-3 h-2.5 w-14 -translate-x-1/2 rounded-full bg-wall ring-1 ring-line" />
        <div className="mt-5 flex items-start justify-between gap-3">
          <LogoPlaque src={h.logo} name={h.name} size="md" />
          {h.devpostUrl && (
            <a
              href={h.devpostUrl}
              {...EXTERNAL}
              data-cursor="link"
              aria-label={`${h.name} on Devpost (opens in a new tab)`}
              title="Devpost"
              className="grid size-11 place-items-center rounded-full border border-line text-ink transition-colors duration-[160ms] hover:border-ink hover:bg-ink hover:text-wall"
            >
              <LinkGlyph kind="devpost" brands={{ github: null, devpost }} size={18} />
            </a>
          )}
        </div>
        <h3 className="mt-4 line-clamp-3 text-[20px] font-[650] leading-6 text-ink">{h.name}</h3>
        {meta && <p className="label mt-2 text-ink-3">{meta}</p>}
        {h.result && (
          <Ribbon gold={h.won} className="mt-3 self-start">
            {h.result}
          </Ribbon>
        )}
        {h.projects.length > 0 && (
          <ul className="mt-auto grid grid-cols-2 gap-2 pt-3" aria-label={`Built at ${h.name}`}>
            {h.projects.slice(0, 2).map((p) => (
              <li key={p.slug} className="min-w-0">
                <ProjectFrame project={p} sizes="120px" vt={false} />
                <p className="mt-1.5 truncate font-mono text-[12px] leading-4 text-ink-2">{p.name}</p>
              </li>
            ))}
          </ul>
        )}
      </article>
    </li>
  );
}
