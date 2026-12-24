/** What can be heard, from where the astronaut is. The files are described in `public/space/sound/sounds.json`; `art/sound/` makes them. */
type Info = { loop?: number; channels: 1 | 2; gain: number };
export type Loop = "air" | "breath" | "jet" | "engine" | "burn" | "rush" | "ship" | "core" | "garden" | "water" | "wash" | "under" | "gate" | "hole" | "relay";
/** The order they arrive in: what flying needs comes first. A name with a number stands for that many takes. */
const SHOTS = { tap: 0, thud: 0, metal: 4, kick: 0, ease: 0, stone: 3, clank: 3, found: 0, wake: 0, leave: 0, board: 0, shut: 0, ignite: 0, door: 0, close: 0, cross: 0, servo: 0, splash: 3, drip: 4, swallow: 0 } as const;
export type Shot = keyof typeof SHOTS;
const LOOPS: Loop[] = ["air", "jet", "rush", "breath", "engine", "burn", "ship", "gate", "hole", "relay", "garden", "water", "wash", "core", "under"];

/** One steady sound: how loud, how fast it runs, where its highs end (Hz) and which side it is on, -1 to 1. */
export type Voice = { level: number; rate?: number; cut?: number; pan?: number };
/** Somewhere a sound comes from: meters to it, and which side of the picture. */
export type Source = { far: number; pan: number };
export type Facts = {
  speed: number; /** how hard he pushes, 0 to 1 */ push: number; boost: boolean; piloting: boolean;
  /** how much he is inside, 0 to 1 */ ship: number; dome: number;
  /** how deep he stands in the pool: 0 dry, 1 his head goes under */ deep: number; wade: number; wash: number;
  core: Source | null; gate: Source | null; hole: Source | null; relay: Source | null;
};

const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
/** Full at the source, half at `near` meters, nothing from `most` on. */
const fade = (far: number, near: number, most: number) => (far >= most ? 0 : (1 - far / most) / (1 + (far / near) ** 2));

/** The mix. Space carries no sound, so what is outside is dull and deep, as if felt through the suit; only rooms have air and highs. */
export function mix(f: Facts): Record<Loop, Voice> {
  const inside = Math.max(f.ship, f.dome), ride = f.piloting ? 1 : 0, fast = clamp(f.speed / (f.piloting ? 260 : 90)), at = (s: Source | null, near: number, most: number, low: number, high: number): Voice => { const k = s ? fade(s.far, near, most) : 0; return { level: k, pan: (s?.pan ?? 0) * clamp((s?.far ?? 0) / near), cut: low + (high - low) * clamp(k * 1.6) }; };
  return {
    air: { level: 1 - 0.75 * inside }, breath: { level: ride ? 0.35 : 1 - 0.6 * fast },
    jet: { level: ride ? 0 : f.push * (f.boost ? 1 : 0.6), rate: f.boost ? 1.12 : 0.96, cut: f.boost ? 7000 : 3800 },
    engine: { level: ride * (0.4 + 0.6 * f.push), rate: 0.82 + 0.3 * fast + (f.boost ? 0.1 : 0), cut: 700 + 3800 * f.push },
    burn: { level: ride && f.boost ? 0.55 + 0.45 * fast : 0, rate: 0.94 + 0.12 * fast }, rush: { level: fast ** 1.4, rate: 0.85 + 0.35 * fast, cut: 1200 + 6000 * fast },
    ship: { level: f.ship }, core: at(f.core, 14, 75, 300, 5000), garden: { level: f.dome * (1 - 0.8 * clamp(f.deep * 2 - 1)) },
    water: { level: f.deep > 0 ? clamp(0.15 + f.wade / 4) * clamp(f.deep * 3) : 0, rate: 0.92 + 0.16 * clamp(f.wade / 5) }, wash: { level: clamp(f.wash) }, under: { level: clamp(f.deep * 4 - 3) },
    gate: at(f.gate, 110, 460, 260, 4200), hole: at(f.hole, 420, 1500, 180, 2600), relay: at(f.relay, 60, 320, 500, 3600),
  };
}

const FILES = "/space/sound/", LEAD = 0.15, SETTING = "sound", LOUD = 1.6; // the whole mix: suit jets then sit near -26 dB, full boost near -16, and the limiter only catches hard hits
type Playing = { source: AudioBufferSourceNode; gain: GainNode; cut: BiquadFilterNode; pan: StereoPannerNode; idle: number; last: Required<Voice> };
type Out = { ctx: AudioContext; master: GainNode; world: BiquadFilterNode; wet: GainNode; send: GainNode };

/** Plays it. Lives longer than a `World`, so a change of graphics does not start it again. Browsers allow sound only after a first key or click. */
export class Sound {
  private out: Out | null = null; private infos: Record<string, Info> = {}; private raw = new Map<string, ArrayBuffer>(); private ready = new Map<string, AudioBuffer>(); private asked = new Set<string>(); private loops = new Map<Loop, Playing>();
  private stop = new AbortController(); private quiet = 0; private lastTake = new Map<string, number>(); private since = new Map<string, number>(); private room = -1; private dull = -1; private started = false; on = true;

  constructor() {
    try { this.on = localStorage.getItem(SETTING) !== "off"; } catch { /* private window */ }
    const wake = () => this.wake(), o = { signal: this.stop.signal, capture: true, passive: true }; for (const e of ["pointerup", "keydown", "touchend"]) addEventListener(e, wake, o);
    document.addEventListener("visibilitychange", () => (document.hidden ? void this.out?.ctx.suspend() : wake()), { signal: this.stop.signal });
  }
  /** For tests. */
  get state() { return { on: this.on, running: this.out?.ctx.state === "running", loaded: this.raw.size + this.ready.size, playing: [...this.loops].filter(([, p]) => p.last.level > 0.02).map(([n]) => n), played: [...this.since.keys()] }; }

  set(on: boolean) {
    this.on = on; try { localStorage.setItem(SETTING, on ? "on" : "off"); } catch { /* private window */ }
    if (on) this.wake(); const o = this.out; if (!o) return; const t = o.ctx.currentTime; o.master.gain.cancelScheduledValues(t); o.master.gain.setTargetAtTime(on ? LOUD : 0, t, on ? 0.12 : 0.05);
    clearTimeout(this.quiet); if (!on) this.quiet = window.setTimeout(() => { if (!this.on) void o.ctx.suspend(); }, 400); // a silent page should not keep the sound chip awake
  }

  private wake() {
    if (!this.on || document.hidden) return; if (!this.out) { try { this.out = this.build(); } catch (e) { console.warn(e); this.on = false; return; } }
    if (this.out.ctx.state !== "running") this.out.ctx.resume().catch(() => { /* not allowed yet: the next key or click tries again */ }); if (!this.started) { this.started = true; void this.load(); }
  }
  private build(): Out {
    const ctx = new AudioContext({ latencyHint: "interactive" }), master = ctx.createGain(), world = ctx.createBiquadFilter(), limit = ctx.createDynamicsCompressor(), wet = ctx.createGain(), send = ctx.createGain(), hall = ctx.createConvolver();
    master.gain.value = 0; master.gain.setTargetAtTime(LOUD, ctx.currentTime, 0.5); world.type = "lowpass"; world.frequency.value = 20000; world.Q.value = 0.4; limit.threshold.value = -9; limit.ratio.value = 12; limit.knee.value = 6; limit.attack.value = 0.003; limit.release.value = 0.25; wet.gain.value = 0;
    // The echo of a big metal room: noise that dies away, its highs first.
    const long = 3.2, n = Math.floor(long * ctx.sampleRate), echo = ctx.createBuffer(2, n, ctx.sampleRate); let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
    for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) { const t = i / ctx.sampleRate; low += (r() - low) * (0.05 + 0.5 * Math.exp(-t * 2.6)); d[i] = low * Math.exp(-t * 2.1) * Math.min(1, t / 0.018); } }
    hall.buffer = echo; send.connect(hall).connect(wet).connect(world); world.connect(master).connect(limit).connect(ctx.destination); return { ctx, master, world, wet, send };
  }
  private async load() {
    try {
      const list = await fetch(`${FILES}sounds.json`, { signal: this.stop.signal }); if (!list.ok) throw new Error(`sounds.json: ${list.status}`); this.infos = await list.json();
      const names = [...LOOPS.slice(0, 3), ...(Object.keys(SHOTS) as Shot[]).flatMap((s) => (SHOTS[s] ? Array.from({ length: SHOTS[s] }, (_, i) => `${s}${i + 1}`) : [s])), ...LOOPS.slice(3)].filter((n) => this.infos[n]);
      let next = 0; const one = async () => { while (next < names.length) { const n = names[next++], a = await fetch(`${FILES}${n}.m4a`, { signal: this.stop.signal }); if (!a.ok) { console.warn(`sound ${n}: ${a.status}`); continue; } this.raw.set(n, await a.arrayBuffer()); if (!this.infos[n].loop) void this.decode(n); } }; await Promise.all([one(), one(), one()]);
    } catch (e) { if (!this.stop.signal.aborted) console.warn(e); }
  }
  /** Loops are long, so they are unpacked only when first needed. */
  private async decode(n: string) { const a = this.raw.get(n), o = this.out; if (!a || !o || this.asked.has(n)) return; this.asked.add(n); try { this.ready.set(n, await o.ctx.decodeAudioData(a)); } catch (e) { console.warn(n, e); } this.raw.delete(n); }

  /** One sound, once. `level` 0 to 1; `gap` keeps the same kind from piling up, in seconds. */
  play(kind: Shot, { level = 1, rate = 1, pan = 0, cut = 20000, take = 0, gap = 0.08 }: { level?: number; rate?: number; pan?: number; cut?: number; /** 1 is the softest; 0 picks any but the last one */ take?: number; gap?: number } = {}) {
    const o = this.out; if (!o || !this.on || o.ctx.state !== "running" || level < 0.01) return; const t = o.ctx.currentTime; if (t - (this.since.get(kind) ?? -9) < gap) return; const many = SHOTS[kind]; let n: string = kind;
    if (many) { let i = take ? clamp(Math.round(take), 1, many) : 1 + Math.floor(Math.random() * many); if (!take && i === this.lastTake.get(kind)) i = (i % many) + 1; this.lastTake.set(kind, i); n = `${kind}${i}`; }
    const b = this.ready.get(n); if (!b) return; this.since.set(kind, t); const s = o.ctx.createBufferSource(), v = this.voice(o, pan, cut); s.buffer = b; s.playbackRate.value = rate; v.gain.gain.value = level * this.infos[n].gain; s.connect(v.cut); s.onended = () => { v.pan.disconnect(); }; s.start();
  }
  private voice(o: Out, pan: number, cut: number) { const c = o.ctx.createBiquadFilter(), gain = o.ctx.createGain(), p = o.ctx.createStereoPanner(); c.type = "lowpass"; c.Q.value = 0.3; c.frequency.value = cut; p.pan.value = clamp(pan, -1, 1); c.connect(gain).connect(p); p.connect(o.world); p.connect(o.send); return { cut: c, gain, pan: p }; }

  /** Every frame. `echo` is how much the room answers, 0 to 1; `deep` how far his head is under water. */
  update(dt: number, voices: Record<Loop, Voice>, echo: number, deep: number) {
    const o = this.out; if (!o || !this.on || o.ctx.state !== "running") return; const t = o.ctx.currentTime;
    if (Math.abs(echo - this.room) > 0.02) { this.room = echo; o.wet.gain.setTargetAtTime(echo * 0.9, t, 0.5); } if (Math.abs(deep - this.dull) > 0.02) { this.dull = deep; o.world.frequency.setTargetAtTime(20000 * 0.025 ** deep, t, 0.08); }
    for (const n of LOOPS) {
      const want = voices[n], level = want.level < 0.004 ? 0 : want.level, now = this.loops.get(n);
      if (!now) { if (!level) continue; const b = this.ready.get(n); if (!b) { void this.decode(n); continue; } const long = this.infos[n].loop!, v = this.voice(o, want.pan ?? 0, want.cut ?? 20000), s = o.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = LEAD; s.loopEnd = LEAD + long; v.gain.gain.value = 0; s.connect(v.cut); s.start(0, LEAD + Math.random() * long); this.loops.set(n, { source: s, ...v, idle: 0, last: { level: 0, rate: 1, cut: want.cut ?? 20000, pan: want.pan ?? 0 } }); continue; }
      const p = now.last, rate = want.rate ?? 1, cut = want.cut ?? 20000, pan = clamp(want.pan ?? 0, -1, 1);
      if (Math.abs(level - p.level) > 0.004 || (!level && p.level)) { now.gain.gain.setTargetAtTime(level * this.infos[n].gain, t, level > p.level ? 0.07 : 0.16); p.level = level; } if (Math.abs(rate - p.rate) > 0.004) { now.source.playbackRate.setTargetAtTime(rate, t, 0.18); p.rate = rate; } if (Math.abs(cut / p.cut - 1) > 0.03) { now.cut.frequency.setTargetAtTime(cut, t, 0.12); p.cut = cut; } if (Math.abs(pan - p.pan) > 0.02) { now.pan.pan.setTargetAtTime(pan, t, 0.08); p.pan = pan; }
      now.idle = level ? 0 : now.idle + dt; if (now.idle > 2) { now.source.stop(); now.pan.disconnect(); this.loops.delete(n); }
    }
  }
  /** Lets everything die away, for when the world is built again. */
  hush() { const o = this.out; if (!o) return; for (const [n, p] of this.loops) { p.gain.gain.setTargetAtTime(0, o.ctx.currentTime, 0.15); p.source.stop(o.ctx.currentTime + 1); p.source.onended = () => p.pan.disconnect(); this.loops.delete(n); } }
  dispose() { this.stop.abort(); clearTimeout(this.quiet); void this.out?.ctx.close(); this.out = null; this.loops.clear(); }
}
