"use client";
// The lights-on sequence (DESIGN.md §4): time-based, never scrubbed. Rows fire top to bottom,
// each tile flickers up once, and the page tokens flip to day at LIGHTS_AT.
import { useCallback, useEffect, useRef, useState } from "react";
import { getLights, setLights, subscribe } from "@/lib/lights";
import { seeded } from "@/lib/gl/wall-layout";

export const ROW_GAP = 140;
export const JITTER = 30;
export const LIGHTS_AT = 120;
export const ROW_MS = 240;
export const SHADOW_MS = 300;

export type Phase = "night" | "sequence" | "lit";

/** Seed value for `start` meaning "lit with no sequence" (every tile at full brightness). */
export const LIT_NOW = Number.NEGATIVE_INFINITY;

/** Tile brightness t ms after its own start: 0→1 in 90ms, one dip to .7 at 150ms, 1 at 240ms. */
export function rowLit(t: number): number {
  if (t <= 0) return 0;
  if (t < 90) return t / 90;
  if (t < 150) return 1 - (0.3 * (t - 90)) / 60;
  if (t < ROW_MS) return 0.7 + (0.3 * (t - 150)) / 90;
  return 1;
}

/** Tile shadow amount: fades in over 300ms once the tile's flicker is done. */
export function rowShadow(t: number): number {
  return Math.min(1, Math.max(0, (t - ROW_MS) / SHADOW_MS));
}

/** Per-tile start offset: its row slot plus a seeded ±30ms jitter. */
export function tileDelay(row: number, index: number): number {
  return row * ROW_GAP + (seeded(index, 91) * 2 - 1) * JITTER;
}

export function sequenceDuration(rows: number): number {
  return Math.max(0, rows - 1) * ROW_GAP + JITTER + ROW_MS + SHADOW_MS;
}

/** Lit amount and shadow for one tile at `now`, given the sequence start. */
export function tileLight(start: number, now: number, row: number, index: number): { lit: number; shadow: number } {
  if (Number.isNaN(start)) return { lit: 0, shadow: 0 };
  if (start === LIT_NOW) return { lit: 1, shadow: 1 };
  const t = now - start - tileDelay(row, index);
  return { lit: rowLit(t), shadow: rowShadow(t) };
}

function prefersReduced(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Owns the phase of the Lobby wall. `start` is a ref read every frame by the renderer:
 * NaN = night, LIT_NOW = lit without a sequence, otherwise the performance.now() start time.
 */
export function useLightsSequence(rows: number): {
  phase: Phase;
  start: React.RefObject<number>;
  fire: () => void;
} {
  const [phase, setPhase] = useState<Phase>("night");
  const phaseRef = useRef<Phase>("night");
  const start = useRef<number>(Number.NaN);
  const rowsRef = useRef(rows);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  const go = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  const run = useCallback(
    (switchLights: boolean) => {
      clearTimers();
      start.current = performance.now();
      go("sequence");
      if (switchLights) timers.current.push(window.setTimeout(() => setLights("on"), LIGHTS_AT));
      timers.current.push(window.setTimeout(() => go("lit"), sequenceDuration(rowsRef.current)));
    },
    [go],
  );

  const fire = useCallback(() => {
    if (phaseRef.current !== "night" || getLights() === "on") return;
    run(true);
  }, [run]);

  useEffect(() => {
    // Hydration: reduced motion, lights already on (another route, or the switch), or a reload
    // deep into the page all skip straight to the lit wall.
    const deep = window.scrollY > window.innerHeight * 0.5;
    if (prefersReduced() || deep || getLights() === "on") {
      setLights("on", { instant: true });
      start.current = LIT_NOW;
      void Promise.resolve().then(() => go("lit"));
    }
    const off = subscribe((v) => {
      if (v === "on" && phaseRef.current === "night") {
        // Someone flipped the switch: play the same sequence (tokens are already on).
        if (prefersReduced()) {
          start.current = LIT_NOW;
          go("lit");
        } else run(false);
      } else if (v === "off") {
        clearTimers();
        start.current = Number.NaN;
        go("night");
      }
    });
    return () => {
      off();
      clearTimers();
    };
  }, [go, run]);

  return { phase, start, fire };
}
