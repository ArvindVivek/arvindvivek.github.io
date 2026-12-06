"use client";
// Page transitions (DESIGN.md §5): View Transitions API when available, else a --wall curtain wipe.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef,
  type AnchorHTMLAttributes, type MouseEvent, type ReactNode,
} from "react";
import { gsap, registerGsap, prefersReduced, DUR, EASE } from "@/lib/motion";
import { play } from "@/lib/sound";

type Navigate = (href: string) => void;
const Ctx = createContext<Navigate | null>(null);

const VT_CSS = `::view-transition-group(*),::view-transition-old(*),::view-transition-new(*){animation-duration:420ms;animation-timing-function:cubic-bezier(.65,0,.35,1)}`;
const MAX_WAIT = 1500; // ms before a slow route stops holding the transition

export function TransitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const curtain = useRef<HTMLDivElement>(null);
  const pending = useRef<(() => void) | null>(null);

  useEffect(() => {
    pending.current?.();
    pending.current = null;
  }, [pathname]);

  const waitForRoute = useCallback(
    (href: string) =>
      new Promise<void>((resolve) => {
        const done = () => {
          window.clearTimeout(timer);
          pending.current = null;
          resolve();
        };
        const timer = window.setTimeout(done, MAX_WAIT);
        pending.current = done;
        router.push(href);
      }),
    [router],
  );

  const navigate = useCallback<Navigate>(
    (href) => {
      play("whoosh");
      if (prefersReduced()) {
        router.push(href);
        return;
      }
      if (typeof document.startViewTransition === "function") {
        document.startViewTransition(() => waitForRoute(href));
        return;
      }
      const el = curtain.current;
      if (!el) {
        router.push(href);
        return;
      }
      registerGsap();
      gsap.killTweensOf(el);
      gsap
        .timeline()
        .fromTo(el, { yPercent: 100, autoAlpha: 1 }, { yPercent: 0, duration: DUR.std, ease: EASE.inOut })
        .add(() => {
          void waitForRoute(href).then(() =>
            gsap.to(el, { yPercent: -100, duration: DUR.std, ease: EASE.inOut, onComplete: () => gsap.set(el, { autoAlpha: 0 }) }),
          );
        });
    },
    [router, waitForRoute],
  );

  return (
    <Ctx.Provider value={navigate}>
      <style href="av-view-transition" precedence="medium">{VT_CSS}</style>
      {children}
      <div
        ref={curtain}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[var(--z-curtain)] bg-wall"
        style={{ visibility: "hidden", transform: "translateY(100%)" }}
      />
    </Ctx.Provider>
  );
}

/** Returns navigate(href) that runs the page transition. Falls back to a plain push outside the provider. */
export function useTransitionNavigate(): Navigate {
  const nav = useContext(Ctx);
  const router = useRouter();
  return useMemo(() => nav ?? ((href: string) => router.push(href)), [nav, router]);
}

type TransitionLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string; children: ReactNode };

/** Internal link that plays the page transition. Same-page and modified clicks behave like a normal link. */
export function TransitionLink({ href, onClick, children, ...rest }: TransitionLinkProps) {
  const navigate = useTransitionNavigate();
  const pathname = usePathname();
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (rest.target && rest.target !== "_self") return;
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin) return;
    const norm = (p: string) => p.replace(/\/+$/, "") || "/";
    if (norm(url.pathname) === norm(pathname)) return;
    e.preventDefault();
    navigate(url.pathname + url.search + url.hash);
  };
  return (
    <Link href={href} onClick={handle} {...rest}>
      {children}
    </Link>
  );
}
