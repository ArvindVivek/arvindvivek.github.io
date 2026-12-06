"use client";
// Three synthesized sounds (DESIGN.md §2), no audio files. Off by default; the choice persists.
import { useCallback, useSyncExternalStore } from "react";
import type { SoundName } from "./contracts";

const KEY = "av-sound";
const listeners = new Set<() => void>();
let enabled: boolean | null = null;
let ctx: AudioContext | null = null;

function readEnabled(): boolean {
  if (enabled === null) {
    try {
      enabled = window.localStorage.getItem(KEY) === "on";
    } catch {
      enabled = false;
    }
  }
  return enabled;
}

export function isSoundOn(): boolean {
  return typeof window !== "undefined" && readEnabled();
}

export function setSoundOn(v: boolean): void {
  enabled = v;
  try {
    window.localStorage.setItem(KEY, v ? "on" : "off");
  } catch {
    // Private mode: the choice lasts for this visit only.
  }
  listeners.forEach((l) => l());
  if (v) play("tick");
}

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function noise(c: AudioContext, seconds: number): AudioBufferSourceNode {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  return src;
}

function env(c: AudioContext, peak: number, attack: number, release: number, at: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
  g.connect(c.destination);
  return g;
}

const SYNTH: Record<SoundName, (c: AudioContext, t: number) => void> = {
  // Wall switch: a low thump plus a short click of filtered noise.
  clunk(c, t) {
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.12);
    o.connect(env(c, 0.45, 0.004, 0.18, t));
    o.start(t);
    o.stop(t + 0.22);
    const n = noise(c, 0.06);
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1400;
    n.connect(lp).connect(env(c, 0.22, 0.002, 0.05, t));
    n.start(t);
  },
  // Frame hover: a tiny click at about -30 dB (gain 0.0316).
  tick(c, t) {
    const o = c.createOscillator();
    o.type = "triangle";
    o.frequency.value = 2400;
    o.connect(env(c, 0.0316, 0.002, 0.03, t));
    o.start(t);
    o.stop(t + 0.05);
  },
  // Route change: band-passed noise sweeping up then down.
  whoosh(c, t) {
    const n = noise(c, 0.5);
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(2200, t + 0.22);
    bp.frequency.exponentialRampToValueAtTime(600, t + 0.45);
    n.connect(bp).connect(env(c, 0.12, 0.18, 0.28, t));
    n.start(t);
  },
};

/** Plays a sound if the visitor turned sound on. Never throws. */
export function play(name: SoundName): void {
  if (!isSoundOn()) return;
  try {
    const c = audio();
    if (c) SYNTH[name](c, c.currentTime + 0.005);
  } catch (e) {
    console.warn("sound failed", e);
  }
}

/** [soundOn, setSoundOn] backed by localStorage. Server snapshot is off. */
export function useSound(): [boolean, (v: boolean) => void] {
  const on = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    isSoundOn,
    () => false,
  );
  const set = useCallback((v: boolean) => setSoundOn(v), []);
  return [on, set];
}
