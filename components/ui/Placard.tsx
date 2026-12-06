// Museum wall label: title, mono meta line, optional body. Server-safe.
import type { PlacardProps } from "@/lib/contracts";

export default function Placard({ title, meta, accent, children }: PlacardProps) {
  return (
    <div className="rounded-[var(--r-card)] border border-line bg-wall-2 p-5" data-accent={accent}>
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="mt-[9px] size-2 shrink-0 rounded-full"
          style={{ background: accent ?? "var(--accent)" }}
        />
        <div className="min-w-0">
          <h3 className="text-[22px] font-[650] leading-[26px] text-ink">{title}</h3>
          {meta && meta.length > 0 && (
            <p className="label mt-2 text-ink-3">
              {meta.map((m, i) => (
                <span key={m + i}>
                  {i > 0 && <span aria-hidden className="mx-2">·</span>}
                  {m}
                </span>
              ))}
            </p>
          )}
        </div>
      </div>
      {children && <div className="mt-3 pl-5 text-ink-2">{children}</div>}
    </div>
  );
}
