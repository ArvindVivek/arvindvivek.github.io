"use client";
// Borrowed accent (DESIGN.md §1, §5): [data-accent] elements set --accent on <html> while they
// cross the viewport center or are hovered. With none active, --accent follows --signal.
import { useEffect } from "react";
import { gsap, registerGsap, prefersReduced } from "@/lib/motion";

const HEX = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i;

export default function AccentWatcher() {
  useEffect(() => {
    registerGsap();
    const root = document.documentElement;
    const centered = new Set<Element>();
    let hovered: Element | null = null;
    let current: string | null = null;
    root.style.setProperty("--accent", "var(--signal)");

    const apply = () => {
      const src = hovered ?? [...centered].at(-1) ?? null;
      const raw = src?.getAttribute("data-accent") ?? "";
      const next = HEX.test(raw) ? raw : null;
      if (next === current) return;
      current = next;
      gsap.killTweensOf(root, "--accent");
      const signal = getComputedStyle(root).getPropertyValue("--signal").trim() || "#E8412A";
      const to = next ?? signal;
      // Back on the default, hand --accent to var(--signal) so it follows the lights.
      const done = () => {
        if (!next) root.style.setProperty("--accent", "var(--signal)");
      };
      if (prefersReduced()) {
        root.style.setProperty("--accent", to);
        done();
      } else {
        gsap.to(root, { "--accent": to, duration: 0.4, ease: "power2.out", onComplete: done });
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) centered.add(e.target);
          else centered.delete(e.target);
        }
        apply();
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    const observed = new WeakSet<Element>();
    const scan = () => {
      document.querySelectorAll("[data-accent]").forEach((el) => {
        if (observed.has(el)) return;
        observed.add(el);
        io.observe(el);
      });
      centered.forEach((el) => {
        if (!el.isConnected) centered.delete(el);
      });
    };
    scan();
    let queued = false;
    const mo = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        scan();
        apply();
      });
    });
    mo.observe(document.body, { childList: true, subtree: true });

    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const el = (e.target as Element | null)?.closest?.("[data-accent]") ?? null;
      if (el === hovered) return;
      hovered = el;
      apply();
    };
    document.addEventListener("pointerover", over);

    return () => {
      io.disconnect();
      mo.disconnect();
      document.removeEventListener("pointerover", over);
    };
  }, []);

  return null;
}
