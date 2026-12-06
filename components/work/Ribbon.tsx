// Result ribbon for awards and hackathon results. Gold uses the DESIGN.md §2 medal finish;
// #141311 ink reads on both ends of the gradient (about 6.8:1 on #B8860B). Plain is a hairline pill.
import clsx from "clsx";
import { Award } from "lucide-react";

export default function Ribbon({
  children, gold = true, className,
}: { children: string; gold?: boolean; className?: string }) {
  return (
    <p
      className={clsx(
        "inline-flex max-w-full items-start gap-2 rounded-[6px] px-2.5 py-1.5 font-mono text-[12px] uppercase leading-4 tracking-[.06em]",
        gold ? "bg-[linear-gradient(135deg,#F5D76E,#B8860B)] text-[#141311]" : "border border-line bg-wall text-ink-2",
        className,
      )}
    >
      <Award aria-hidden size={14} strokeWidth={2} className="mt-px shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
