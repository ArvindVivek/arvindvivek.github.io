"use client";
// Site navigation (DESIGN.md §5): 56px top bar, desktop room rail, mobile "Menu" sheet.
import { useEffect, useState, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { FileText, Mail, Menu, Volume2, VolumeX } from "lucide-react";
import { ROOMS, type RoomId } from "@/lib/contracts";
import { useSound } from "@/lib/sound";
import LightSwitch from "./LightSwitch";
import { useSmoothScroll } from "./SmoothScroll";
import Dialog from "@/components/ui/Dialog";

// Layout renders <Nav/> without props, and client code cannot read lib/content.ts.
const CONTACT = [
  { label: "Email", href: "mailto:arvind.v@berkeley.edu", icon: "mail" },
  { label: "GitHub", href: "https://github.com/ArvindVivek", icon: "github" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/arvind-vivekanandan", icon: "linkedin" },
] as const;

const GITHUB_PATH =
  "M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6 0-3.2 0 0 1-.3 3.4 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8.1 3.2.8.8 1.3 1.9 1.3 3.1 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1.2.9 2.3v3.4c0 .3.2.7.8.6A12 12 0 0 0 12 .3";
const LINKEDIN_PATH =
  "M20.4 20.5h-3.6v-5.6c0-1.3 0-3-1.8-3s-2.1 1.4-2.1 2.9v5.7H9.3V9h3.4v1.6h.1c.5-.9 1.6-1.8 3.4-1.8 3.6 0 4.3 2.4 4.3 5.5v6.2zM5.3 7.4a2.1 2.1 0 1 1 0-4.2 2.1 2.1 0 0 1 0 4.2zM7.1 20.5H3.6V9h3.5v11.5zM22.2 0H1.8C.8 0 0 .8 0 1.7v20.6c0 .9.8 1.7 1.8 1.7h20.4c1 0 1.8-.8 1.8-1.7V1.7C24 .8 23.2 0 22.2 0z";

function ContactIcon({ icon }: { icon: (typeof CONTACT)[number]["icon"] }) {
  if (icon === "mail") return <Mail size={18} aria-hidden />;
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="currentColor" aria-hidden>
      <path d={icon === "github" ? GITHUB_PATH : LINKEDIN_PATH} />
    </svg>
  );
}

/** Tracks which room section sits under the viewport center. */
function useCurrentRoom(enabled: boolean): RoomId | null {
  const [current, setCurrent] = useState<RoomId | null>(null);
  const pathname = usePathname();
  useEffect(() => {
    if (!enabled) return;
    const ids = new Set<string>(ROOMS.map((r) => r.id));
    const sections = [...document.querySelectorAll<HTMLElement>("section[id]")].filter((s) => ids.has(s.id));
    if (!sections.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setCurrent(e.target.id as RoomId);
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [enabled, pathname]);
  return enabled ? current : null;
}

/** Which fixed chrome sits over a night-only scene, so it can wear night tokens too. */
interface NightUnder {
  bar: boolean;
  rail: boolean;
  menu: boolean;
}
const DAY: NightUnder = { bar: false, rail: false, menu: false };

/**
 * Night-only scenes (the Contact room, the 404) carry `data-scene="night"` and stay dark whatever
 * the lights say. Checks, per scroll frame, whether one sits under the top bar (its 28px center
 * line), the rail (viewport center) or the mobile Menu button (44px above the bottom edge).
 */
function useNightUnder(): NightUnder {
  const [night, setNight] = useState<NightUnder>(DAY);
  const pathname = usePathname();
  useEffect(() => {
    let raf = 0;
    const check = () => {
      raf = 0;
      const scenes = [...document.querySelectorAll<HTMLElement>('[data-scene="night"]')].map((s) => s.getBoundingClientRect());
      const over = (y: number) => scenes.some((r) => r.top <= y && r.bottom > y);
      const h = window.innerHeight;
      const next = { bar: over(28), rail: over(h / 2), menu: over(h - 44) };
      setNight((prev) => (prev.bar === next.bar && prev.rail === next.rail && prev.menu === next.menu ? prev : next));
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [pathname]);
  return night;
}

export default function Nav() {
  const pathname = usePathname();
  const onHome = pathname === "/";
  // The rail lists the home page's rooms, so it only shows where those rooms hang: the home page,
  // and /kit/ (the system kit carries one section per room id).
  const showRail = onHome || pathname.startsWith("/kit");
  const current = useCurrentRoom(showRail);
  const night = useNightUnder();
  const [sound, setSound] = useSound();
  const [sheet, setSheet] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { scrollTo } = useSmoothScroll();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const roomHref = (id: RoomId) => (onHome ? `#${id}` : `/#${id}`);
  const jump = (id: RoomId) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (!onHome || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const go = () => {
      scrollTo(`#${id}`);
      history.replaceState(null, "", `#${id}`);
    };
    if (sheet) {
      setSheet(false);
      // Wait for the sheet to release the scroll lock before gliding.
      requestAnimationFrame(() => requestAnimationFrame(go));
    } else go();
  };

  return (
    <>
      <header
        className={clsx(
          "fixed inset-x-0 top-0 z-[var(--z-nav)] h-14 transition-[background-color,border-color,backdrop-filter] duration-[420ms]",
          scrolled ? "border-b border-line bg-wall/80 backdrop-blur-md" : "border-b border-transparent",
          night.bar && "night",
        )}
      >
        <nav aria-label="Site" className="container-x flex h-full items-center justify-between gap-3">
          <Link
            href="/"
            aria-label="Arvind Vivekanandan, home"
            data-cursor="link"
            className="grid size-10 place-items-center rounded-full border border-ink/80 text-[15px] font-extrabold tracking-[-.02em] text-ink transition-colors hover:bg-ink hover:text-wall"
            style={{ fontVariationSettings: '"wdth" 75, "opsz" 96' }}
            onClick={(e) => {
              if (onHome && !e.metaKey && !e.ctrlKey) {
                e.preventDefault();
                scrollTo(0);
                history.replaceState(null, "", "/");
              }
            }}
          >
            AV
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <a
              href="/resume.pdf"
              target="_blank"
              rel="noopener"
              data-cursor="link"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-[15px] font-semibold text-wall transition-transform hover:-translate-y-px"
            >
              <FileText size={16} aria-hidden />
              Resume
            </a>
            <LightSwitch size="sm" />
            <button
              type="button"
              aria-pressed={sound}
              aria-label="Sound"
              title={sound ? "Turn sound off" : "Turn sound on"}
              data-cursor="link"
              onClick={() => setSound(!sound)}
              className="grid size-10 place-items-center rounded-full border border-line text-ink transition-colors hover:border-ink"
            >
              {sound ? <Volume2 size={18} aria-hidden /> : <VolumeX size={18} aria-hidden className="text-ink-2" />}
            </button>
          </div>
        </nav>
      </header>

      {showRail && (
        <nav
          aria-label="Rooms"
          className={clsx("fixed right-2 top-1/2 z-[var(--z-nav)] hidden -translate-y-1/2 lg:block", night.rail && "night")}
        >
          <ol className="flex flex-col gap-0.5 rounded-full border border-line/70 bg-wall/70 px-1 py-2 backdrop-blur-sm">
            {ROOMS.map((r) => {
              const active = current === r.id;
              return (
                <li key={r.id}>
                  <a
                    href={roomHref(r.id)}
                    onClick={jump(r.id)}
                    aria-current={active ? "location" : undefined}
                    aria-label={`${r.no} ${r.label}`}
                    data-cursor="link"
                    className="group/rail relative flex h-7 w-6 items-center justify-center rounded-full outline-offset-0"
                  >
                    <span
                      className="label pointer-events-none absolute right-full mr-2 whitespace-nowrap rounded-full border border-line bg-wall-2 px-3 py-1.5 text-ink opacity-0 shadow-[0_8px_20px_-12px_rgb(0_0_0/.4)] transition-[opacity,translate] duration-[160ms] translate-x-1 group-hover/rail:translate-x-0 group-hover/rail:opacity-100 group-focus-visible/rail:translate-x-0 group-focus-visible/rail:opacity-100"
                    >
                      <span className="tabular-nums text-ink-3">{r.no}</span> {r.label}
                    </span>
                    <span
                      aria-hidden
                      className={clsx(
                        "h-px transition-[width,background-color] duration-[420ms]",
                        active ? "w-4 bg-accent" : "w-2 bg-ink-3 group-hover/rail:w-3 group-hover/rail:bg-ink",
                      )}
                    />
                  </a>
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      <button
        type="button"
        onClick={() => setSheet(true)}
        aria-haspopup="dialog"
        aria-label="Menu"
        title="Menu"
        className={clsx(
          // A compact solid disc in the corner: small enough not to sit over a line of body text.
          "fixed bottom-4 right-4 z-[var(--z-nav)] grid size-11 place-items-center rounded-full bg-ink text-wall ring-1 ring-wall/40 shadow-[0_8px_24px_-8px_rgb(0_0_0/.55)] lg:hidden",
          night.menu && "night",
        )}
      >
        <Menu size={20} aria-hidden />
      </button>

      <Dialog open={sheet} onClose={() => setSheet(false)} label="Menu" variant="sheet">
        <div className="container-x flex min-h-full flex-col pb-10 pt-3">
          <div className="flex h-11 items-center">
            <span className="label text-ink-3">Rooms</span>
          </div>
          <ol className="mt-4 grid gap-0.5">
            {ROOMS.map((r) => (
              <li key={r.id}>
                <a
                  href={roomHref(r.id)}
                  onClick={jump(r.id)}
                  className={clsx(
                    "flex items-baseline gap-4 rounded-lg py-1.5 text-[28px] font-semibold leading-[1.15] tracking-[-.01em]",
                    current === r.id ? "text-ink" : "text-ink-2",
                  )}
                >
                  <span className="w-8 font-serif text-[20px] font-normal italic text-ink-3">{r.no}</span>
                  {r.label}
                  {current === r.id && <span aria-hidden className="size-2 self-center rounded-full bg-accent" />}
                </a>
              </li>
            ))}
          </ol>
          <div className="mt-auto flex items-end justify-between gap-6 border-t border-line pt-6">
            <ul className="grid gap-3">
              {CONTACT.map((c) => (
                <li key={c.label}>
                  <a
                    href={c.href}
                    {...(c.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}
                    className="inline-flex items-center gap-3 text-[17px] font-medium text-ink"
                  >
                    <ContactIcon icon={c.icon} />
                    {c.label}
                  </a>
                </li>
              ))}
            </ul>
            <div className="flex flex-col items-center gap-2">
              <LightSwitch />
              <span className="label text-ink-3">Lights</span>
            </div>
          </div>
        </div>
      </Dialog>
    </>
  );
}
