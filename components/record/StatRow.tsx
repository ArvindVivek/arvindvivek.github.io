// Row of big numerals with mono labels (Hello room). Counter counts up the numeric ones on entry.
import Counter from "@/components/ui/Counter";
import Reveal from "@/components/ui/Reveal";

export interface StatRowProps {
  stats: { value: string; label: string }[];
}

export default function StatRow({ stats }: StatRowProps) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
      {stats.map((s, i) => (
        <Reveal key={s.label} delay={Math.min(i, 7) * 0.06} className="border-t border-line pt-5">
          <dt className="sr-only">{s.label}</dt>
          <dd>
            <Counter
              value={s.value}
              className="block text-[clamp(38px,11vw,64px)] font-bold leading-none tracking-[-.02em] [font-variation-settings:'wdth'_80]"
            />
            <span aria-hidden className="label mt-3 block max-w-[28ch] text-ink-3">
              {s.label}
            </span>
          </dd>
        </Reveal>
      ))}
    </dl>
  );
}
