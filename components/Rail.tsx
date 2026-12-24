"use client";
// The menu: a colored rail on wide screens, a two-row sticky header on phones. It wears the color of
// the section on screen, found with an IntersectionObserver (nothing runs during a scroll).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SECTIONS, colorOf, type SectionId } from "@/lib/sections";
import ThemeButton from "./ThemeButton";

export default function Rail({ contact }: { contact: ReactNode }) {
  const [active, setActive] = useState<SectionId>("home");
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id as SectionId);
      },
      { rootMargin: "-50% 0px -49% 0px" }, // whichever section crosses the middle of the screen
    );
    for (const s of SECTIONS) io.observe(document.getElementById(s.id)!);
    return () => io.disconnect();
  }, []);

  // Settle on a whole section once a scroll has ended, in the direction it was going. Runs only after
  // "scrollend", so it never competes with scrolling. Not CSS scroll-snap: that pulls a mouse wheel's
  // small steps back to where they began, so the page never leaves the first section.
  // Only where every section fits one screen (e2e checks 1280x720 and up).
  useEffect(() => {
    const fits = matchMedia("(min-width: 1024px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)");
    let last = scrollY; // where the page last came to rest, or was when the last glide began
    let timer = 0;
    const settle = () => {
      const moved = scrollY - last;
      last = scrollY;
      if (!fits.matches) return;
      const at = scrollY / innerHeight;
      // Under 4% of a screen is a stray touch: go to the nearest. A wheel's single step is 11 to 17%.
      const to = Math.abs(moved) < innerHeight * 0.04 ? Math.round(at) : moved > 0 ? Math.ceil(at - 0.01) : Math.floor(at + 0.01);
      if (Math.abs(to * innerHeight - scrollY) > 1) scrollTo({ top: to * innerHeight });
    };
    // Quick wheel steps each fire their own "scrollend"; 120ms of quiet makes them one movement.
    const wait = () => {
      clearTimeout(timer);
      timer = window.setTimeout(settle, 120);
    };
    const hold = () => clearTimeout(timer);
    addEventListener("scrollend", wait);
    addEventListener("wheel", hold, { passive: true });
    return () => {
      clearTimeout(timer);
      removeEventListener("scrollend", wait);
      removeEventListener("wheel", hold);
    };
  }, []);

  // Phones: keep the current item visible in the sideways menu row.
  useEffect(() => {
    const ul = list.current;
    const a = ul?.querySelector<HTMLElement>("[aria-current]");
    if (ul && a) ul.scrollTo({ left: a.offsetLeft - (ul.clientWidth - a.offsetWidth) / 2 });
  }, [active]);

  return (
    <header
      style={{ backgroundColor: colorOf(active) }}
      className="rail sticky top-0 z-10 text-white transition-colors duration-200 lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col lg:p-7"
    >
      <div className="flex h-14 items-center justify-between px-5 lg:h-auto lg:px-0">
        <a href="#home" aria-label="Arvind Vivekanandan, home" className="display text-[34px] lg:text-[56px]">AV</a>
        <div className="flex items-center gap-1.5"><div className="lg:hidden">{contact}</div><ThemeButton /></div>
      </div>
      <nav aria-label="Sections" className="lg:mt-10">
        <ul ref={list} className="no-bar relative flex h-12 items-center gap-1 overflow-x-auto px-3 lg:h-auto lg:flex-col lg:items-stretch lg:px-0">
          {SECTIONS.map((s) => (
            <li key={s.id} className="shrink-0">
              <a
                href={`#${s.id}`}
                aria-current={active === s.id ? "true" : undefined}
                className="flex h-10 items-center rounded-lg px-3 text-[15px] font-semibold hover:bg-white/15 aria-[current]:bg-white aria-[current]:text-night lg:h-11 lg:text-[18px]"
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-auto hidden lg:block">{contact}</div>
    </header>
  );
}
