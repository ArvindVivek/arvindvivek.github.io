// Row of big numerals with mono labels (Hello room). Counter counts up the numeric ones on entry.
import clsx from "clsx";
import Counter from "@/components/ui/Counter";
import Reveal from "@/components/ui/Reveal";

export interface StatRowProps {
  stats: { value: string; label: string }[];
  /** Smaller numerals and tighter gaps, for a half-width column under the bio. */
  compact?: boolean;
}

export default function StatRow({ stats, compact = false }: StatRowProps) {
  return (
    <dl className={clsx("grid grid-cols-2", compact ? "gap-x-5 gap-y-6 md:grid-cols-4" : "gap-x-6 gap-y-10 lg:grid-cols-4")}>
      {stats.map((s, i) => (
        <Reveal key={s.label} delay={Math.min(i, 7) * 0.06} className={clsx("border-t border-line", compact ? "pt-3" : "pt-5")}>
          <dt className="sr-only">{s.label}</dt>
          <dd>
            <Counter
              value={s.value}
              className={clsx(
                "block font-bold leading-none tracking-[-.02em] [font-variation-settings:'wdth'_80]",
                compact ? "text-[clamp(30px,8vw,40px)]" : "text-[clamp(38px,11vw,64px)]",
              )}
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
