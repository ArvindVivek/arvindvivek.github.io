// One project's page (DESIGN.md "/work/[slug]/"): the cover (shared view-transition name with the card
// it came from, 8 of 12 columns on desktop) beside the label table (4), name and tagline, links, description, highlights, the gallery rail
// and the next project by rank. The page's --accent is the project's accent.
import type { CSSProperties, ReactNode } from "react";
import clsx from "clsx";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { ProjectView } from "@/lib/content";
import { TransitionLink } from "@/components/system/Transition";
import Chip from "@/components/ui/Chip";
import ProjectFrame from "./ProjectFrame";
import ProjectLinks, { type Brands } from "./ProjectLinks";
import Gallery from "./Gallery";
import { KIND_ONE, STATUS_LABEL } from "./labels";

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[112px_1fr] gap-4 border-b border-line py-3.5">
      <dt className="label pt-[5px] text-ink-3">{term}</dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </div>
  );
}

function yearText(p: ProjectView): string {
  const a = p.start?.slice(0, 4);
  const b = p.end?.slice(0, 4);
  if (a && b && a !== b) return `${a} to ${b}`;
  if (a && !b && (p.status === "in-progress" || p.status === "coming-soon")) return `${a} to now`;
  return String(p.year);
}

/** Logos and phone screenshots (not wide screenshots) look soft and cropped under object-cover. */
function coverIsLogoLike(p: ProjectView): boolean {
  const c = p.cover;
  return !!(c?.w && c.h && c.w / c.h < 1.5);
}

export default function ProjectDetail({ project: p, next, brands }: { project: ProjectView; next: ProjectView; brands: Brands }) {
  const result = p.award ?? (p.hackathon?.result ? `${p.hackathon.result}, ${p.hackathon.event}` : null);
  return (
    <article
      className="pb-[var(--room-pad)] pt-[calc(56px+clamp(32px,7vh,88px))]"
      style={{ "--accent": p.accent } as CSSProperties}
      data-accent={p.accent}
      aria-labelledby="project-title"
    >
      <div className="container-x">
        <TransitionLink
          href="/work/"
          data-cursor="link"
          className="label inline-flex h-11 items-center gap-2 text-ink-2 transition-colors hover:text-ink"
        >
          <ArrowLeft aria-hidden size={16} />
          All work
        </TransitionLink>

        <header className="mt-6 md:mt-8">
          <p className="label flex items-center gap-2 text-ink-3">
            <span aria-hidden className="size-2 rounded-full" style={{ background: p.accent }} />
            {KIND_ONE[p.kind]} · {p.year}
          </p>
          <h1 id="project-title" className="room-title mt-4 max-w-[16ch] text-ink [overflow-wrap:break-word]">
            {p.name}
          </h1>
        </header>
        <p className="wall-text mt-5 max-w-[30ch] text-ink-2 md:max-w-[56ch] md:text-[clamp(22px,2vw,30px)] md:leading-[1.2]">{p.tagline}</p>

        {/* Hero: cover (8 of 12 columns) beside the facts (4), so title, cover and facts share the first
            screen at 1440x900. The cover box is height-capped; squarish or tall art (logos, phone
            screens) is contained, not cropped. Phones stack everything. */}
        <div className="mt-8 grid grid-cols-1 gap-10 md:mt-8 md:grid-cols-12 md:items-start md:gap-6">
          <div className="md:col-span-8">
            <ProjectFrame
              project={p}
              use="cover"
              ratio={p.cover ? "auto" : "16/10"}
              link={false}
              priority
              sizes="(min-width: 1440px) 880px, (min-width: 768px) 66vw, 92vw"
              className={clsx("md:max-h-[min(50svh,520px)] md:w-full", coverIsLogoLike(p) && "[&_img]:object-contain [&_img]:p-6")}
            />
          </div>

          <dl className="border-t border-line md:col-span-4" data-testid="project-facts">
            <Row term="Year">{yearText(p)}</Row>
            <Row term="Role">{p.role}</Row>
            <Row term="Status">{STATUS_LABEL[p.status]}</Row>
            <Row term="Type">{KIND_ONE[p.kind]}</Row>
            {p.stack.length > 0 && (
              <Row term="Built with">
                <ul className="flex flex-wrap gap-2">
                  {p.stack.map((s) => (
                    <li key={s}>
                      <Chip>{s}</Chip>
                    </li>
                  ))}
                </ul>
              </Row>
            )}
            {result && <Row term="Result">{result}</Row>}
          </dl>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-12 md:mt-16 md:grid-cols-12 md:gap-6">
          <div className="md:col-span-8">
            <ProjectLinks links={p.links} brands={brands} name={p.name} />
            <p className={`${p.links.length ? "mt-8" : ""} max-w-[62ch] text-ink`}>{p.description}</p>
            {p.highlights.length > 0 && (
              <div className="mt-10">
                <h2 className="label text-ink-3">Highlights</h2>
                <ul className="mt-4 max-w-[62ch] space-y-3">
                  {p.highlights.map((h) => (
                    <li key={h} className="flex gap-3 text-ink-2">
                      <span aria-hidden className="mt-[10px] size-1.5 shrink-0 rounded-full bg-accent" />
                      {h}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      {p.gallery.length > 0 && (
        <section className="mt-[clamp(72px,12vh,140px)]" aria-labelledby="gallery-title" data-testid="gallery">
          <div className="container-x mb-6 flex items-end justify-between border-b border-line pb-4">
            <h2 id="gallery-title" className="text-[22px] font-[650] leading-[26px] text-ink">
              Screens
            </h2>
            <p className="label text-ink-3">
              {p.gallery.length} {p.gallery.length === 1 ? "image" : "images"}
              <span className="hidden sm:inline">, select one to enlarge</span>
            </p>
          </div>
          <Gallery items={p.gallery} name={p.name} />
        </section>
      )}

      {next.slug !== p.slug && (
        <nav className="container-x mt-[clamp(96px,14vh,180px)]" aria-label="Next project">
          <div className="border-t border-line pt-8">
            <p className="label text-ink-3">Up next</p>
            <TransitionLink
              href={next.href}
              data-cursor="link"
              className="group mt-3 inline-flex items-center gap-3 text-ink"
            >
              <span className="wall-text">Next: {next.name}</span>
              <ArrowRight aria-hidden className="size-7 shrink-0 transition-transform duration-[160ms] group-hover:translate-x-1 md:size-10" />
            </TransitionLink>
            <div className="mt-8 md:w-2/3">
              <ProjectFrame project={next} use="cover" sizes="(min-width: 768px) 60vw, 92vw" cursorLabel="Next" />
            </div>
          </div>
        </nav>
      )}
    </article>
  );
}
