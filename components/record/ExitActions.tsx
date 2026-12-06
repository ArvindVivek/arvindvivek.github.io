"use client";
// Contact room interactive bits: the email link (click copies, with a real mailto: href for no-JS
// and for browsers that block clipboard access) and the footer line.
import { Copy, ArrowUp } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { useSmoothScroll } from "@/components/system/SmoothScroll";
import LightSwitch from "@/components/system/LightSwitch";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older or locked-down browsers: the selection-based copy still works inside a click.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;opacity:0;pointer-events:none";
    document.body.appendChild(ta);
    ta.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      ta.remove();
    }
  }
}

export function EmailLink({ email }: { email: string }) {
  const { show } = useToast();
  return (
    <a
      href={`mailto:${email}`}
      data-cursor="link"
      title="Copy email address"
      onClick={async (e) => {
        e.preventDefault();
        if (await copyText(email)) show("Email copied");
        else window.location.href = `mailto:${email}`;
      }}
      className="wall-text group inline-flex max-w-full items-center gap-4 break-all underline decoration-line decoration-2 underline-offset-[10px] transition-[text-decoration-color] hover:decoration-accent"
    >
      {email}
      <Copy aria-hidden className="size-[.6em] shrink-0 text-ink-3 transition-colors group-hover:text-ink" />
    </a>
  );
}

export function ExitFooter({ name, year }: { name: string; year: number }) {
  const { scrollTo } = useSmoothScroll();
  return (
    <footer className="container-x relative">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 border-t border-line py-6">
        <p className="label text-ink-3">
          {year} <span aria-hidden>·</span> {name}
        </p>
        <div className="flex items-center gap-5">
          <button
            type="button"
            data-cursor="link"
            onClick={() => scrollTo(0)}
            className="label inline-flex h-11 items-center gap-2 text-ink-2 transition-colors hover:text-ink"
          >
            <ArrowUp size={14} aria-hidden />
            Back to top
          </button>
          <LightSwitch />
        </div>
      </div>
    </footer>
  );
}
