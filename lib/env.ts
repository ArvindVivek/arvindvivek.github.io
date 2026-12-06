"use client";
// Environment hooks. Server snapshot is the conservative default (no motion assumptions).
import { useSyncExternalStore } from "react";

function mediaHook(query: string, serverValue: boolean) {
  return function useMedia(): boolean {
    return useSyncExternalStore(
      (cb) => {
        const m = window.matchMedia(query);
        m.addEventListener("change", cb);
        return () => m.removeEventListener("change", cb);
      },
      () => window.matchMedia(query).matches,
      () => serverValue,
    );
  };
}

export const useReducedMotion = mediaHook("(prefers-reduced-motion: reduce)", false);
export const useFinePointer = mediaHook("(hover: hover) and (pointer: fine)", false);
export const useIsMobile = mediaHook("(max-width: 767px)", false);

export function usePageVisible(): boolean {
  return useSyncExternalStore(
    (cb) => {
      document.addEventListener("visibilitychange", cb);
      return () => document.removeEventListener("visibilitychange", cb);
    },
    () => document.visibilityState === "visible",
    () => true,
  );
}
