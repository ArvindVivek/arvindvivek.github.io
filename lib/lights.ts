"use client";
// Lights state: an external store mirrored onto <html data-lights>. The pre-paint script in
// app/layout.tsx sets the first value, so this store reads the DOM as its source of truth.
import { useSyncExternalStore, useCallback } from "react";
import type { Lights } from "./contracts";

type Listener = (v: Lights) => void;
const listeners = new Set<Listener>();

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
