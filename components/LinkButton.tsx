import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";

/** A link to another site, drawn as a real button: filled for the main one, outlined for the rest. */
export default function LinkButton({ href, about, outline = false, className = "", children }: { href: string; about?: string; outline?: boolean; className?: string; children: ReactNode }) {
  const look = outline ? "bg-page text-mark hover:bg-c hover:text-white" : "bg-c text-white hover:brightness-85";
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-mark px-4 text-[15px] font-bold transition-[background-color,color,filter] ${look} ${className}`}
    >
      {children}
      <ArrowUpRight size={18} strokeWidth={2.5} aria-hidden />
      <span className="sr-only">{about ? `${about} ` : ""}(opens in a new tab)</span>
    </a>
  );
}
