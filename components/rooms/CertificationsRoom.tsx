// 07 Certifications: one shelf per group, flip cards on each (DESIGN.md §4).
import type { CertView } from "@/lib/content";
import RoomHeader from "@/components/ui/RoomHeader";
import CertCard from "@/components/honors/CertCard";

interface Props {
  groups: { label: string; items: CertView[] }[];
  total: number;
  topIssuers: [string, number][];
}

export default function CertificationsRoom({ groups, total, topIssuers }: Props) {
  const stat = `${total} certifications`;
  // Issuer counts sit under the header: beside the title they overflow at 390px.
  const issuers = topIssuers.map(([name, n]) => `${n} from ${name.replace(/\s*\(.*\)/, "")}`).join(", ");
  return (
    <section id="certifications" aria-labelledby="certifications-title" data-room="07" className="room">
      <div className="container-x">
        <RoomHeader id="certifications" title="Certifications" stat={stat} />
        {issuers && <p className="label -mt-8 mb-12 text-ink-3 md:-mt-10">{issuers}</p>}
        <div className="flex flex-col gap-14 md:gap-20">
          {groups.map((g) => (
            <div key={g.label} role="group" aria-label={`${g.label} certifications`} data-testid="cert-shelf">
              <h3 className="label mb-5 flex items-baseline gap-3 text-ink-3">
                <span className="text-ink">{g.label}</span>
                <span className="tabular-nums">{g.items.length}</span>
              </h3>
              <div className="relative pb-5">
                <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-[repeat(auto-fill,200px)] md:justify-between md:gap-x-6">
                  {g.items.map((c, i) => (
                    <CertCard key={c.id} cert={c} index={i} />
                  ))}
                </div>
                {/* The shelf: a hairline plank with a soft shadow beneath. */}
                <div
                  aria-hidden
                  className="absolute inset-x-0 bottom-0 h-2.5 rounded-[3px] border border-line bg-wall-2 shadow-[0_14px_22px_-12px_rgb(20_19_17/.35)] in-data-[lights=off]:shadow-none"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
