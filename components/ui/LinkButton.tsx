// Pill link styled as a button. Internal paths use the page transition; http/mailto/files open natively.
import clsx from "clsx";
import type { ReactNode } from "react";
import { TransitionLink } from "@/components/system/Transition";

export interface LinkButtonProps {
  href: string;
  children: ReactNode;
  /** Leading icon element, e.g. <Mail size={16} aria-hidden />. */
  icon?: ReactNode;
  /** solid: ink fill; outline: hairline; ghost: text with underline on hover. */
  variant?: "solid" | "outline" | "ghost";
  /** Wrap in data-magnetic so the cursor pulls it. */
  magnetic?: boolean;
  /** Force a new tab (defaults to true for http links and PDFs). */
  newTab?: boolean;
  className?: string;
}

export default function LinkButton({ href, children, icon, variant = "solid", magnetic, newTab, className }: LinkButtonProps) {
  const native = /^(https?:|mailto:|tel:)/.test(href) || /\.(pdf|zip)$/i.test(href);
  const blank = newTab ?? (/^https?:/.test(href) || /\.pdf$/i.test(href));
  const cls = clsx(
    "inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full text-[15px] font-semibold transition-[background-color,color,border-color,translate] duration-[160ms]",
    variant === "solid" && "bg-ink px-5 text-wall hover:-translate-y-px",
    variant === "outline" && "border border-ink/80 px-5 text-ink hover:bg-ink hover:text-wall",
    variant === "ghost" && "px-1 text-ink underline decoration-line decoration-2 underline-offset-[6px] hover:decoration-accent",
    className,
  );
  const inner = (
    <>
      {icon}
      {children}
    </>
  );
  const link = native ? (
    <a href={href} className={cls} data-cursor="link" {...(blank ? { target: "_blank", rel: "noopener" } : {})}>
      {inner}
    </a>
  ) : (
    <TransitionLink href={href} className={cls} data-cursor="link">
      {inner}
    </TransitionLink>
  );
  return magnetic ? (
    <span data-magnetic className="inline-block">
      {link}
    </span>
  ) : (
    link
  );
}
