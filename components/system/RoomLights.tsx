"use client";
// Room lights: every home-page room waits in the dark until the visitor walks in, then flicks its
// own lights on (a short fluorescent flicker, then its frames light in sequence). JS only arms it
// (html.rooms-armed), so no-JS and reduced motion render every room lit. The look lives in the
// "Room lights" block of app/globals.css; this file only decides when each room lights.
import { useEffect } from "react";
import { getLights, subscribe } from "@/lib/lights";
import { REDUCED_QUERY } from "@/lib/motion";
import { play } from "@/lib/sound";

export const ARMED_CLASS = "rooms-armed";
/** Every room but Contact, which is always night and has no lights to turn on. */
const ROOMS = "section.room[data-room]:not(#contact)";

/** A room lights when its top crosses 65% of the viewport: the visitor is in it, not just glimpsing it. */
export const TRIGGER = 0.65;
/** Scrim flicker length; frames start lighting once the tubes have caught (globals.css room-flicker). */
export const FLICKER_MS = 350;
/** Stagger between frames: fast enough to read as one switch, slow enough to see the sequence. */
export const FRAME_STEP_MS = 60;
/** Frame stagger never spans more than this, so a room full of frames stays under ~700ms total. */
export const FRAME_SPAN_MS = 400;
/** One frame's fade (globals.css room-frame-on); FRAME_SPAN_MS + this is the ~700ms cap. */
export const FRAME_FADE_MS = 300;
/** After this the room is marked fully lit and the scrim and animation hooks are dropped. */
export const SETTLE_MS = FLICKER_MS + FRAME_SPAN_MS + FRAME_FADE_MS + 50;

// Session memory across client-side navigation: a room lit once stays lit, and the switch
// sound plays at most once per visit.
const litRooms = new Set<string>();
let soundPlayed = false;

/** Start offsets (ms) for n frames: FRAME_STEP_MS apart, squeezed so the last starts by FRAME_SPAN_MS. */
export function frameDelays(n: number, step = FRAME_STEP_MS, span = FRAME_SPAN_MS): number[] {
  if (n <= 0) return [];
  const s = n > 1 ? Math.min(step, span / (n - 1)) : 0;
  return Array.from({ length: n }, (_, i) => Math.round(i * s));
}

export default function RoomLights() {
  useEffect(() => {
    if (window.matchMedia(REDUCED_QUERY).matches) return;
    const root = document.documentElement;
    const pending = new Set(document.querySelectorAll<HTMLElement>(ROOMS));
    const timers: number[] = [];

    const light = (el: HTMLElement, animate: boolean) => {
      pending.delete(el);
      litRooms.add(el.id);
      io.unobserve(el);
      if (!animate) {
        el.dataset.roomLit = "on";
        return;
      }
      const frames = Array.from(el.querySelectorAll<HTMLElement>(".av-frame"));
      const delays = frameDelays(frames.length);
      frames.forEach((f, i) => f.style.setProperty("--room-frame-delay", `${FLICKER_MS + delays[i]}ms`));
      el.dataset.roomLit = "flicker";
      if (!soundPlayed) {
        soundPlayed = true;
        play("clunk");
      }
      timers.push(
        window.setTimeout(() => {
          el.dataset.roomLit = "on";
          frames.forEach((f) => f.style.removeProperty("--room-frame-delay"));
        }, SETTLE_MS),
      );
    };

    const io = new IntersectionObserver(
      (entries) => {
        if (getLights() !== "on") return;
        for (const e of entries) {
          const el = e.target as HTMLElement;
          if (e.isIntersecting && pending.has(el)) light(el, true);
        }
      },
      // The observed band is the top 65% of the viewport, so entering it is crossing TRIGGER.
      { rootMargin: `0px 0px -${Math.round((1 - TRIGGER) * 100)}% 0px` },
    );

    // Lights just came on (or the page loaded lit): any room already on screen or above it lights
    // at once, so nothing the visitor can see ever goes dark in front of them.
    const settle = () => {
      const vh = window.innerHeight;
      const tops = Array.from(pending, (el) => [el, el.getBoundingClientRect().top] as const);
      for (const [el, top] of tops) if (litRooms.has(el.id) || top < vh) light(el, false);
    };

    pending.forEach((el) => io.observe(el));
    if (getLights() === "on") settle();
    root.classList.add(ARMED_CLASS);
    const unsubscribe = subscribe((v) => {
      if (v === "on") settle();
    });

    return () => {
      unsubscribe();
      io.disconnect();
      timers.forEach((t) => window.clearTimeout(t));
      root.classList.remove(ARMED_CLASS);
    };
  }, []);

  return null;
}
