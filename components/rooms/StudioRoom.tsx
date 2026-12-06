// 04 Kitchen Labs (DESIGN.md §4): the studio's plaque, tagline and blurb, then the salon wall of apps.
import { ExternalLink } from "lucide-react";
import type { StudioView } from "@/lib/content";
import RoomHeader from "@/components/ui/RoomHeader";
import LogoPlaque from "@/components/ui/LogoPlaque";
import StudioWall from "@/components/work/StudioWall";
import { EXTERNAL } from "@/components/work/ProjectLinks";
import { toCard } from "@/components/work/ProjectFrame";

export default function StudioRoom({ studio }: { studio: StudioView }) {
  return (
    <section id="studio" aria-labelledby="studio-title" data-room="04" className="room">
      <div className="container-x">
        <RoomHeader id="studio" title="Kitchen Labs" stat={`${studio.appCount} apps`} />
        <div className="mb-12 grid grid-cols-1 gap-8 md:mb-16 md:grid-cols-12 md:gap-6">
          <div className="flex items-start gap-5 md:col-span-7">
            {/* Wrappers carry the visibility: LogoPlaque's own inline-flex would beat a passed `hidden`. */}
            <span className="hidden shrink-0 sm:block">
              <LogoPlaque src="/media/logos/kitchenlabs.png" name={studio.name} size="lg" />
            </span>
            <span className="shrink-0 sm:hidden">
              <LogoPlaque src="/media/logos/kitchenlabs.png" name={studio.name} size="md" />
            </span>
            <p className="wall-text max-w-[18ch] text-ink">{studio.tagline}</p>
          </div>
          <div className="md:col-span-5">
            <p className="label text-ink-3">{studio.appCount} apps</p>
            <p className="mt-3 max-w-[62ch] text-ink-2">{studio.blurb}</p>
            <a
              href={studio.url}
              {...EXTERNAL}
              data-cursor="link"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[15px] font-semibold text-wall transition-[translate] duration-[160ms] hover:-translate-y-px"
            >
              <ExternalLink aria-hidden size={16} />
              Visit Kitchen Labs
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>
        </div>
        <StudioWall apps={studio.apps.map(toCard)}categories={studio.categories} categoriesUsable={studio.categoriesUsable} />
      </div>
    </section>
  );
}
