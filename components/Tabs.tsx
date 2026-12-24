"use client";
/** Filter buttons above a section's content. One group shows at a time, so a section stays one screen. */
export default function Tabs({ labels, value, onChange, name }: { labels: string[]; value: number; onChange: (i: number) => void; name: string }) {
  return (
    <div role="group" aria-label={name} className="no-bar -mx-5 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:px-0">
      {labels.map((l, i) => (
        <button
          key={l}
          type="button"
          aria-pressed={i === value}
          onClick={() => onChange(i)}
          className="h-10 shrink-0 rounded-full border border-line px-4 text-[15px] font-semibold text-ink-2 hover:border-mark hover:text-mark aria-pressed:border-mark aria-pressed:bg-c aria-pressed:text-white"
        >
          {l}
        </button>
      ))}
    </div>
  );
}
