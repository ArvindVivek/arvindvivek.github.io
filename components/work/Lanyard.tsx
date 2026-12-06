// One hackathon lanyard badge (DESIGN.md §4 "05"): a 2px strap in the first linked project's accent,
// a 260x400 card with a punch hole, logo plaque, name, date, place, result ribbon (gold for a win),
// a cover panel (the first linked project's art, or a typographic fallback) and a Devpost link.
// Server-safe; LanyardRail adds the motion. The strap is 80px on phones and 120px from md up.
import type { HackathonView, Icon } from "@/lib/content";
import LogoPlaque from "@/components/ui/LogoPlaque";
import ProjectFrame from "./ProjectFrame";
import Ribbon from "./Ribbon";
import { EXTERNAL, LinkGlyph } from "./ProjectLinks";

export default function Lanyard({ h, devpost }: { h: HackathonView; devpost: Icon | null }) {
  const strap = h.projects[0]?.accent ?? "var(--ink-3)";
  const meta = [h.dateLabel, h.location].filter(Boolean).join(" · ");
  const withArt = h.projects.find((p) => p.thumb ?? p.cover);
  const year = h.date.slice(0, 4);
  return (
    <li
      data-badge
      data-testid="lanyard"
      className="relative w-[260px] shrink-0 origin-top snap-center pt-20 md:pt-[120px]"
      data-accent={h.projects[0]?.accent}
    >
      <span
        aria-hidden
        className="absolute left-1/2 top-0 h-[98px] w-[2px] -translate-x-1/2 [mask-image:linear-gradient(to_bottom,transparent,#000_40%)] md:h-[138px]"
        style={{ background: strap }}
      />
      <article
        aria-label={h.name}
        className="relative flex h-[400px] flex-col rounded-[var(--r-card)] border border-line bg-wall-2 p-5 shadow-[0_1px_0_rgb(20_19_17/.06),0_22px_40px_-24px_rgb(20_19_17/.45)] in-data-[lights=off]:shadow-none"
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
        <h3 className="mt-3 line-clamp-2 text-[20px] font-[650] leading-6 text-ink">{h.name}</h3>
        {meta && <p className="label mt-2 text-ink-3">{meta}</p>}
        {h.result && (
          <Ribbon gold={h.won} className="mt-3 self-start">
            {h.result}
          </Ribbon>
        )}
        {/* Lower body: fills the rest of the card, so no badge has an empty half. */}
        <div className="relative mt-3 min-h-[96px] flex-1">
          {withArt ? (
            <>
              <div className="absolute inset-0 [&>*]:h-full [&>*]:w-full">
                <ProjectFrame project={withArt} sizes="220px" vt={false} cursorLabel="Open" />
              </div>
              <p
                className="pointer-events-none absolute bottom-2 left-2 max-w-[calc(100%-16px)] truncate rounded-full bg-wall/85 px-2.5 py-1 font-mono text-[12px] leading-4 text-ink"
                aria-hidden
              >
                {h.projects.map((p) => p.name).slice(0, 2).join(" + ")}
              </p>
            </>
          ) : (
            <div
              aria-hidden
              className="absolute inset-0 flex flex-col justify-between overflow-hidden rounded-[var(--r-frame)] border border-line p-3"
              style={{
                backgroundColor: `color-mix(in srgb, ${strap} 10%, var(--wall))`,
                backgroundImage: `repeating-linear-gradient(135deg, color-mix(in srgb, ${strap} 16%, transparent) 0 1px, transparent 1px 11px)`,
              }}
            >
              <p className="label line-clamp-1 text-ink-3">{h.name}</p>
              <div>
                <p className="text-[48px] font-bold leading-none tracking-[-.02em] text-ink [font-variation-settings:'wdth'_80]">{year}</p>
                <p className="label mt-1.5 line-clamp-1 text-ink-2">{h.result ?? "Participant"}</p>
              </div>
            </div>
          )}
        </div>
      </article>
    </li>
  );
}
