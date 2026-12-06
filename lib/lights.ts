"use client";
// Lights state: an external store mirrored onto <html data-lights>. The pre-paint script in
// app/layout.tsx sets the first value, so this store reads the DOM as its source of truth.
// Every change is saved to sessionStorage, so a reload or a direct visit to /work/ keeps the
// visitor's choice for the rest of the tab's session (a fresh session still opens in the dark lobby).
import { useSyncExternalStore, useCallback } from "react";
import type { Lights } from "./contracts";

/** sessionStorage key. app/layout.tsx PRE_PAINT reads the same key: keep them in sync. */
export const LIGHTS_KEY = "av-lights";

type Listener = (v: Lights) => void;
const listeners = new Set<Listener>();

/** A stored value, or null when nothing valid was saved this session. */
export function parseLights(raw: string | null | undefined): Lights | null {
  return raw === "on" || raw === "off" ? raw : null;
}

export interface InitialLightsInput {
  path: string;
  /** The value saved earlier this session, if any. */
  stored: Lights | null;
  reducedMotion: boolean;
  /** Reloaded more than half a screen down the page. */
  deep: boolean;
}

/**
 * The value <html data-lights> starts with. app/layout.tsx PRE_PAINT inlines this same logic as a
 * string (it must run before React loads); change both together.
 * - Home: dark, unless reduced motion or a deep reload (the Lobby skips straight to lit then) or the
 *   visitor already turned the lights on this session.
 * - Every other route: on, unless the visitor turned them off this session.
 */
export function initialLights({ path, stored, reducedMotion, deep }: InitialLightsInput): Lights {
  if (path === "/") return reducedMotion || deep || stored === "on" ? "on" : "off";
  return stored === "off" ? "off" : "on";
}

/** Session storage can throw (privacy modes, disabled storage); losing the choice is harmless. */
function save(v: Lights): void {
  try {
    window.sessionStorage.setItem(LIGHTS_KEY, v);
  } catch {
    /* storage unavailable: the choice lasts until the next full page load */
  }
}

export function getLights(): Lights {
  if (typeof document === "undefined") return "on";
  return document.documentElement.dataset.lights === "off" ? "off" : "on";
}

export function setLights(v: Lights, o?: { instant?: boolean }): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (root.dataset.lights === v) return;
  if (o?.instant) {
    const prev = root.style.transition;
    root.style.transition = "none";
    root.dataset.lights = v;
    // Force style flush, then restore the token transition.
    void root.offsetHeight;
    root.style.transition = prev;
  } else {
    root.dataset.lights = v;
  }
  save(v);
  listeners.forEach((l) => l(v));
}

export function subscribe(cb: Listener): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useLights(): [Lights, (v: Lights) => void] {
  const value = useSyncExternalStore(
    (cb) => subscribe(() => cb()),
    getLights,
    () => "on" as Lights,
  );
  const set = useCallback((v: Lights) => setLights(v), []);
  return [value, set];
}
