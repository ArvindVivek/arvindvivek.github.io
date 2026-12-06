// 404: night style (DESIGN.md §5). The .night class re-themes this wrapper even when the page lights are on;
// data-scene="night" tells the Nav to wear night tokens while it sits over this page.
import type { Metadata } from "next";
import { ArrowLeft, LayoutGrid } from "lucide-react";
import LinkButton from "@/components/ui/LinkButton";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div data-scene="night" className="night relative isolate flex min-h-svh items-center overflow-hidden bg-wall text-ink">
      {/* One cold beam from above, like a single light left on. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_45%_70%_at_50%_-8%,rgb(255_226_176/.16),transparent_70%)]"
      />
      {/* An empty frame on the wall: the work that should hang here is missing. */}
      <div
        aria-hidden
        className="absolute right-[max(20px,8vw)] top-1/2 hidden aspect-[4/5] w-[min(26vw,340px)] -translate-y-1/2 rounded-[10px] border border-dashed border-line lg:block"
      />
      <div className="container-x py-32">
        <p aria-hidden className="font-serif text-[clamp(28px,3vw,44px)] italic leading-none text-ink-3">
          404
        </p>
        <h1 className="room-title mt-3 max-w-[12ch] text-[clamp(52px,10vw,160px)]">This room is empty.</h1>
        <p className="mt-6 max-w-[40ch] text-ink-2">The page you wanted is not here. The rest of the gallery is still lit.</p>
        <div className="mt-10 flex flex-wrap gap-3">
          <LinkButton href="/" icon={<ArrowLeft size={16} aria-hidden />}>
            Back to the start
          </LinkButton>
          <LinkButton href="/work/" variant="outline" icon={<LayoutGrid size={16} aria-hidden />}>
            See all work
          </LinkButton>
        </div>
      </div>
    </div>
  );
}
