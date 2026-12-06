// Internal test page: every system-kit primitive, in whichever light state is active (flip with the switch).
// Sections reuse the room ids so the nav rail and current-room highlight can be checked here.
import type { Metadata } from "next";
import { ArrowRight, FileText, Mail } from "lucide-react";
import { getBrand, getEmployers, getProjects } from "@/lib/content";
import type { RoomId } from "@/lib/contracts";
import RoomHeader from "@/components/ui/RoomHeader";
import Frame from "@/components/ui/Frame";
import GeneratedCover from "@/components/ui/GeneratedCover";
import Placard from "@/components/ui/Placard";
import Reveal from "@/components/ui/Reveal";
import SplitReveal from "@/components/ui/SplitReveal";
import Magnetic from "@/components/ui/Magnetic";
import Tilt from "@/components/ui/Tilt";
import Counter from "@/components/ui/Counter";
import Chip from "@/components/ui/Chip";
import BrandIcon from "@/components/ui/BrandIcon";
import LogoPlaque from "@/components/ui/LogoPlaque";
import LinkButton from "@/components/ui/LinkButton";
import LightSwitch from "@/components/system/LightSwitch";
import { DialogDemo, FilterDemo, FlipLightsButton, ToastDemo } from "./KitClient";

export const metadata: Metadata = { title: "System kit", robots: { index: false, follow: false } };

function Room({ id, title, stat, children }: { id: RoomId; title: string; stat?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="room">
      <div className="container-x">
        <RoomHeader id={id} title={title} stat={stat} />
        {children}
      </div>
    </section>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <p className="label mb-4 text-ink-3">{children}</p>;
}

export default function KitPage() {
  const projects = getProjects();
  const withCover = projects.filter((p) => p.cover).slice(0, 3);
  const noCover = projects.filter((p) => !p.cover);
  const studio = projects.filter((p) => p.isStudio).slice(0, 4);
  const kinds = [...new Set(projects.map((p) => p.kindLabel))];
  const employers = getEmployers().slice(0, 6);
  const brands = ["react", "typescript", "nextdotjs", "github", "python", "supabase", "swift", "vercel"]
    .map((s) => getBrand(s))
    .filter((b) => b !== null);

  const coverSamples = [
    ...noCover.slice(0, 5).map((p) => ({ name: p.name, accent: p.accent, kindLabel: p.kindLabel })),
    { name: "A Much Longer Project Name For Wrapping", accent: "#FDE047", kindLabel: "Products" },
  ];

  return (
    <>
      <Room id="lobby" title="System kit" stat="Internal test page">
        <p className="wall-text max-w-[22ch] text-ink">Every shared piece, in the light state you choose.</p>
        <div className="mt-10 flex flex-wrap items-center gap-4">
          <LightSwitch />
          <LightSwitch size="sm" />
          <FlipLightsButton />
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <LinkButton href="/resume.pdf" icon={<FileText size={16} aria-hidden />} magnetic>
            Resume
          </LinkButton>
          <LinkButton href="mailto:arvind.v@berkeley.edu" variant="outline" icon={<Mail size={16} aria-hidden />}>
            Email
          </LinkButton>
          <LinkButton href="/" variant="ghost" icon={<ArrowRight size={16} aria-hidden />}>
            Back to the start
          </LinkButton>
        </div>
      </Room>

      <Room id="hello" title="Frames" stat={`${withCover.length} with art`}>
        <div className="grid gap-6 md:grid-cols-3">
          {withCover.map((p, i) => (
            <div key={p.slug}>
              <Frame
                media={p.thumb ?? p.cover}
                fallback={{ name: p.name, accent: p.accent, kindLabel: p.kindLabel }}
                href={i === 0 ? "/" : undefined}
                accent={p.accent}
                sizes="(min-width: 768px) 33vw, 100vw"
                priority={i === 0}
              />
              <p className="mt-3 text-[17px] font-semibold">{p.name}</p>
              <p className="label text-ink-3">{i === 0 ? "Linked frame (view cursor)" : "Static frame"}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 grid max-w-xl grid-cols-2 gap-6">
          <Frame media={withCover[1]?.cover ?? null} fallback={{ name: "Portrait", accent: "#14A6A0" }} ratio="4/5" sizes="50vw" />
          <Frame media={null} fallback={{ name: noCover[0]?.name ?? "Fallback", accent: noCover[0]?.accent ?? "#0EA5E9", kindLabel: noCover[0]?.kindLabel }} ratio="4/5" sizes="50vw" href="/" />
        </div>
      </Room>

      <Room id="experience" title="Generated covers" stat="For work without art">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {coverSamples.map((c) => (
            <div key={c.name} className="overflow-hidden rounded-[var(--r-frame)]">
              <GeneratedCover {...c} />
            </div>
          ))}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {studio.map((p) => (
            <div key={p.slug} className="overflow-hidden rounded-[var(--r-frame)]">
              <GeneratedCover name={p.name} accent={p.accent} kindLabel={p.kindLabel} ratio="4/5" />
            </div>
          ))}
        </div>
      </Room>

      <Room id="work" title="Placards" stat="Wall labels">
        <div className="grid gap-6 md:grid-cols-3">
          <Placard title="Valvision" meta={["2024", "Computer vision", "1st place"]} accent="#E11D48">
            Reads a Valorant clip and maps where every player stands.
          </Placard>
          <Placard title="Kitchen Labs" meta={["37 apps", "Studio"]} accent="#14A6A0" />
          <Placard title="No accent" meta={["Default signal"]} />
        </div>
      </Room>

      <Room id="studio" title="Logos and brands" stat={`${employers.length} plaques`}>
        <Label>LogoPlaque sm / md / lg, wide, monogram</Label>
        <div className="flex flex-wrap items-end gap-4">
          {employers.map((e) => (
            <LogoPlaque key={e.name} src={e.logo} name={e.name} size="md" />
          ))}
          <LogoPlaque src="/media/logos/cisco.svg" name="Cisco" size="sm" />
          <LogoPlaque src="/media/logos/amazon.svg" name="Amazon" size="lg" shape="wide" />
          <LogoPlaque src={null} name="Snarky Peek" size="lg" />
          <LogoPlaque src={null} name="Oxford Academy" size="md" />
        </div>
        <Label>
          <span className="mt-10 block">BrandIcon (brand color, then mono)</span>
        </Label>
        <div className="flex flex-wrap items-center gap-5">
          {brands.map((b) => (
            <BrandIcon key={b.title} {...b} size={28} />
          ))}
          <span className="h-6 w-px bg-line" />
          {brands.slice(0, 4).map((b) => (
            <BrandIcon key={b.title + "m"} {...b} size={28} mono className="text-ink-2" />
          ))}
        </div>
      </Room>

      <Room id="hackathons" title="Chips and filters" stat={`${kinds.length} kinds`}>
        <div className="flex flex-wrap gap-2">
          <Chip>TypeScript</Chip>
          <Chip accent="#E11D48">With accent dot</Chip>
          <Chip active>Active</Chip>
          {brands.slice(0, 3).map((b) => (
            <Chip key={b.title} icon={<BrandIcon {...b} size={14} mono />}>
              {b.title}
            </Chip>
          ))}
        </div>
        <div className="mt-8">
          <FilterDemo
            options={[
              { value: "all", label: "All", count: projects.length },
              ...kinds.slice(0, 5).map((k) => ({ value: k, label: k, count: projects.filter((p) => p.kindLabel === k).length })),
            ]}
          />
        </div>
      </Room>

      <Room id="awards" title="Counters" stat="Count up once">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
          {["37", "100+", "$2.5M", "1,240"].map((v) => (
            <div key={v} className="border-t border-line pt-4">
              <Counter value={v} className="block text-[clamp(44px,6vw,88px)] font-bold leading-none" />
              <p className="label mt-3 text-ink-3">Sample {v}</p>
            </div>
          ))}
        </div>
      </Room>

      <Room id="certifications" title="Reveals" stat="Play once">
        <SplitReveal as="p" by="words" text="Wall text rises word by word the first time it scrolls into view." className="wall-text max-w-[26ch]" />
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[0, 0.08, 0.16].map((d, i) => (
            <Reveal key={d} delay={d}>
              <Placard title={`Reveal ${i + 1}`} meta={[`delay ${d}s`]}>
                Fades and rises 24px over 900ms.
              </Placard>
            </Reveal>
          ))}
        </div>
      </Room>

      <Room id="education" title="Magnetic and tilt" stat="Fine pointer only">
        <div className="flex flex-wrap items-center gap-10">
          <Magnetic>
            <span className="inline-flex h-14 items-center rounded-full bg-ink px-7 text-[17px] font-semibold text-wall" data-cursor="link">
              Magnetic
            </span>
          </Magnetic>
          <Tilt className="w-full max-w-sm">
            <Frame
              media={withCover[2]?.cover ?? null}
              fallback={{ name: "Tilt", accent: "#8B5CF6" }}
              sizes="400px"
            />
          </Tilt>
        </div>
      </Room>

      <Room id="tools" title="Dialog and toast" stat="Esc closes">
        <div className="flex flex-wrap gap-3">
          <DialogDemo />
          <ToastDemo />
        </div>
      </Room>

      <Room id="beyond" title="Cursor and accent" stat="Hover me">
        <div className="grid gap-4 sm:grid-cols-3">
          <div data-cursor="link" className="grid h-36 place-items-center rounded-[var(--r-card)] border border-line bg-wall-2">
            <span className="label text-ink-2">data-cursor=link</span>
          </div>
          <div data-cursor="view" data-cursor-label="Open" data-accent="#E11D48" className="grid h-36 place-items-center rounded-[var(--r-card)] border border-line bg-wall-2">
            <span className="label text-ink-2">view + accent #E11D48</span>
          </div>
          <div data-cursor="drag" data-accent="#FDE047" className="grid h-36 place-items-center rounded-[var(--r-card)] border border-line bg-wall-2">
            <span className="label text-ink-2">drag + accent #FDE047</span>
          </div>
        </div>
        <div className="mt-6 flex items-center gap-3">
          <span className="size-6 rounded-full bg-accent" />
          <span className="label text-ink-3">Current --accent</span>
          <input aria-label="Cursor hides over inputs" placeholder="Cursor hides here" className="ml-6 h-10 rounded-full border border-line bg-wall-2 px-4 text-[15px]" />
        </div>
      </Room>

      <Room id="contact" title="Type and palette" stat="Tokens">
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {["wall", "wall-2", "ink", "ink-2", "ink-3", "line"].map((t) => (
            <div key={t} className="rounded-[var(--r-card)] border border-line p-3">
              <div className="h-14 rounded-lg border border-line" style={{ background: `var(--${t})` }} />
              <p className="label mt-2 text-ink-3">--{t}</p>
            </div>
          ))}
        </div>
        <p className="label mt-10 mb-3 text-ink-3">Type scale</p>
        <p className="room-title">Room title</p>
        <p className="wall-text mt-4 max-w-[24ch]">Wall text for short, large statements.</p>
        <p className="mt-4 max-w-[62ch] text-ink-2">
          Body copy sits at 16 over 26, and 17 over 28 from 1280px. Secondary text uses ink-2, which keeps at least 6.9 to 1
          against the wall by day and 9 to 1 at night.
        </p>
      </Room>
    </>
  );
}
