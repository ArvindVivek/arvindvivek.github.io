// 03 Selected work (DESIGN.md §4): up to eight featured projects in alternating rows, then the
// "In storage" strip of the next sixteen, ending in a link to every project.
import clsx from "clsx";
import { getBrand, type ProjectView } from "@/lib/content";
import RoomHeader from "@/components/ui/RoomHeader";
import Chip from "@/components/ui/Chip";
import ProjectFrame, { toCard } from "@/components/work/ProjectFrame";
import ProjectLinks, { type Brands } from "@/components/work/ProjectLinks";
import WorkRowArt from "@/components/work/WorkRowArt";
import StorageStrip from "@/components/work/StorageStrip";
import Ribbon from "@/components/work/Ribbon";
import { KIND_ONE } from "@/components/work/labels";

export interface WorkRoomProps {
  featured: ProjectView[];
  storage: ProjectView[];
  total: number;
}

function Row({ p, i, brands }: { p: ProjectView; i: number; brands: Brands }) {
  const flip = i % 2 === 1;
  return (
    <li className="grid grid-cols-1 items-center gap-6 md:grid-cols-12" data-testid="work-row">
      <div className={clsx("md:col-span-7", flip ? "md:col-start-6 md:row-start-1" : "md:col-start-1")}>
        <WorkRowArt gallery={p.gallery} accent={p.accent}>
          <ProjectFrame project={p} use="cover" sizes="(min-width: 768px) 58vw, 100vw" />
        </WorkRowArt>
      </div>
      <div className={clsx("md:col-span-4 md:row-start-1", flip ? "md:col-start-1" : "md:col-start-9")}>
        <p className="label text-ink-3">
          <span aria-hidden className="mr-2 inline-block size-2 rounded-full align-[1px]" style={{ background: p.accent }} />
          {KIND_ONE[p.kind]}
        </p>
        <h3 className="mt-3 text-[22px] font-[650] leading-[26px] text-ink">{p.name}</h3>
        <p className="mt-2 text-ink-2">{p.tagline}</p>
        <p className="label mt-3 text-ink-3">
          {p.year} · {p.role}
        </p>
        {p.stack.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Built with">
            {p.stack.slice(0, 5).map((s) => (
              <li key={s}>
                <Chip>{s}</Chip>
              </li>
            ))}
          </ul>
        )}
        {p.award && <Ribbon className="mt-4">{p.award}</Ribbon>}
        <ProjectLinks links={p.links} brands={brands} name={p.name} variant="icons" className="mt-5" />
      </div>
    </li>
  );
}

export default function WorkRoom({ featured, storage, total }: WorkRoomProps) {
  const brands: Brands = { github: getBrand("github"), devpost: getBrand("devpost") };
  return (
    <section id="work" aria-labelledby="work-title" data-room="03" className="room">
      <div className="container-x">
        <RoomHeader id="work" title="Selected work" stat={`${featured.length} on view, ${total} in all`} />
        <ol className="flex flex-col gap-[clamp(72px,12vh,160px)]">
          {featured.map((p, i) => (
            <Row key={p.slug} p={p} i={i} brands={brands} />
          ))}
        </ol>
      </div>
      {storage.length > 0 && <StorageStrip projects={storage.map(toCard)}total={total} />}
    </section>
  );
}
