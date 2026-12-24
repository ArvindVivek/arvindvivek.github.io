// Holds the sound files to their rules: names, channels, length, size, loudness, peaks, and seams of the loops.
// node scripts/check-sound.mjs            everything must be there
// node scripts/check-sound.mjs --partial  checks only what is there
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "../public/space/sound");
const RATE = 48000;
const EDGE = 0.25; // seconds of the loop repeated before and after it
const START = 0.15; // the player loops from here
const TOTAL_KB = 3000;
// name: [seconds, channels]
const LOOPS = {
  air: [24, 2], breath: [16, 1], jet: [6, 1], engine: [8, 1], burn: [8, 2], rush: [10, 2], ship: [24, 2], core: [12, 1],
  garden: [24, 2], water: [10, 1], wash: [6, 1], under: [12, 2], gate: [16, 1], hole: [24, 2], relay: [10, 1],
};
const SHOTS = {
  ignite: [3, 1], kick: [2, 2], ease: [1.5, 1], board: [2.4, 1], shut: [1.2, 1], leave: [1.8, 1], door: [2.6, 1], close: [2.4, 1],
  wake: [4, 2], cross: [4, 2], swallow: [5, 2], splash1: [1.5, 1], splash2: [1.5, 1], splash3: [1.5, 1],
  drip1: [0.6, 1], drip2: [0.6, 1], drip3: [0.6, 1], drip4: [0.6, 1], metal1: [1.2, 1], metal2: [1.2, 1], metal3: [1.2, 1], metal4: [1.2, 1],
  stone1: [1, 1], stone2: [1, 1], stone3: [1, 1], thud: [0.6, 1], clank1: [0.8, 1], clank2: [0.8, 1], clank3: [0.8, 1],
  servo: [2, 1], found: [2.5, 2], tap: [0.12, 1],
};

const partial = process.argv.includes("--partial");
const faults = [];
const db = (x) => 20 * Math.log10(x + 1e-12);

function run(bin, args) {
  const r = spawnSync(bin, args, { maxBuffer: 1 << 28 });
  if (r.error || r.status !== 0) throw new Error(`${bin}: ${r.error?.message ?? r.stderr.toString().slice(-300)}`);
  return r;
}

/** One array of samples per channel. */
function decode(path, channels) {
  const raw = run("ffmpeg", ["-v", "error", "-i", path, "-f", "f32le", "-ar", `${RATE}`, "-"]).stdout;
  const all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  return Array.from({ length: channels }, (_, c) => all.filter((_, i) => i % channels === c));
}

/** ffmpeg's own meter. Short sounds get silence after them, so that a 400 ms block fits. */
function meter(path) {
  const text = run("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-af", "apad=pad_dur=0.6,ebur128=peak=true:framelog=info", "-f", "null", "-"]).stderr.toString();
  const end = text.slice(text.lastIndexOf("Summary:"));
  const moment = [...text.matchAll(/ M:\s*(-?[\d.]+)/g)].map((m) => +m[1]);
  return { whole: +/I:\s*(-?[\d.]+) LUFS/.exec(end)[1], peak: +/Peak:\s*(-?[\d.]+) dBFS/.exec(end)[1], loudest: Math.max(...moment) };
}

/** Energy in half-octave bands of a window, in dB. */
function bands(x, from, size) {
  const edges = Array.from({ length: 14 }, (_, i) => 60 * 2 ** (i / 2));
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  for (let i = 0; i < size; i++) re[i] = x[from + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let len = 2; len <= size; len <<= 1) {
    for (let i = 0; i < size; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const a = (-2 * Math.PI * k) / len;
        const p = i + k;
        const q = p + len / 2;
        const xr = re[q] * Math.cos(a) - im[q] * Math.sin(a);
        const xi = re[q] * Math.sin(a) + im[q] * Math.cos(a);
        re[q] = re[p] - xr; im[q] = im[p] - xi;
        re[p] += xr; im[p] += xi;
      }
    }
  }
  return edges.slice(1).map((hi, b) => {
    let sum = 0;
    for (let i = Math.ceil((edges[b] * size) / RATE); i < (hi * size) / RATE; i++) sum += re[i] ** 2 + im[i] ** 2;
    return 10 * Math.log10(sum / size + 1e-12);
  });
}

const distance = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / a.length);

/**
 * The player jumps from START + loop to START. Four proofs per channel: the step over the jump is no bigger than the steps around it, the two places hold the
 * same wave, a window across the jump holds no click, and the spectrum before and after the jump differs no more than two neighboring windows elsewhere in the loop do.
 */
function seam(name, x, seconds) {
  const a = Math.round(START * RATE);
  const n = seconds * RATE;
  const b = a + n;
  let usual = 0;
  for (let i = a - 2400; i < a + 2400; i++) usual = Math.max(usual, Math.abs(x[i + 1] - x[i]));
  const step = Math.abs(x[a] - x[b - 1]);
  if (step > usual) faults.push(`${name}: step at the seam ${step.toFixed(4)}, usual motion up to ${usual.toFixed(4)}`);
  let off = 0;
  let power = 0;
  for (let i = -2400; i < 2400; i++) {
    off += (x[a + i] - x[b + i]) ** 2;
    power += x[a + i] ** 2;
  }
  const same = 10 * Math.log10(off / power);
  if (same > -12) faults.push(`${name}: the two ends of the loop are not the same wave (${same.toFixed(1)} dB)`);
  const size = 4096;
  const joined = new Float32Array(size * 2);
  joined.set(x.subarray(b - size, b), 0);
  joined.set(x.subarray(a, a + size), size);
  const here = distance(bands(joined, 0, size), bands(joined, size, size));
  // a window that lies across the jump, against both sides: a click would fill its upper bands
  const burst = (y, p) => {
    const [before, across, after] = [p, p + size / 2, p + size].map((q) => bands(y, q, size));
    return Math.max(...across.map((v, i) => (i < 5 ? -99 : v - Math.max(before[i], after[i]))));
  };
  const click = burst(joined, 0);
  let clicks = 0;
  const normal = [];
  for (let p = a; p + 2 * size < b; p += Math.floor(n / 40)) {
    normal.push(distance(bands(x, p, size), bands(x, p + size, size)));
    clicks = Math.max(clicks, burst(x, p));
  }
  if (click > clicks + 0.5) faults.push(`${name}: a click at the seam, ${click.toFixed(1)} dB over both sides, elsewhere at most ${clicks.toFixed(1)}`);
  const most = Math.max(...normal);
  if (here > most * 1.15) faults.push(`${name}: spectrum changes by ${here.toFixed(1)} dB at the seam, elsewhere at most ${most.toFixed(1)}`);
  return { step: step / usual, same, here, most };
}

let total = 0;
let count = 0;
const listed = existsSync(join(DIR, "sounds.json")) ? JSON.parse(readFileSync(join(DIR, "sounds.json"), "utf8")) : {};
for (const [group, isLoop] of [[LOOPS, true], [SHOTS, false]]) {
  for (const [name, [seconds, channels]] of Object.entries(group)) {
    const path = join(DIR, `${name}.m4a`);
    if (!existsSync(path)) {
      if (!partial) faults.push(`${name}: file missing`);
      continue;
    }
    count++;
    const kb = statSync(path).size / 1024;
    total += kb;
    const probe = JSON.parse(run("ffprobe", ["-v", "error", "-show_streams", "-of", "json", path]).stdout).streams;
    const s = probe[0];
    if (probe.length !== 1 || s.codec_name !== "aac" || s.profile !== "LC" || +s.sample_rate !== RATE || s.channels !== channels)
      faults.push(`${name}: is ${s.codec_name} ${s.profile} ${s.sample_rate} Hz, ${s.channels} channels`);
    const x = decode(path, channels);
    const want = seconds + (isLoop ? 2 * EDGE : 0);
    const long = x[0].length / RATE;
    if (long < want - 0.001 || long > want + 0.05) faults.push(`${name}: ${long.toFixed(3)} s long, should be ${want}`);
    const { whole, peak, loudest } = meter(path);
    if (peak > -2) faults.push(`${name}: true peak ${peak} dBTP`);
    const mean = Math.max(...x.map((c) => Math.abs(c.reduce((p, v) => p + v, 0) / c.length)));
    if (mean > 0.002) faults.push(`${name}: DC ${mean.toFixed(4)}`);
    let note;
    if (isLoop) {
      if (Math.abs(whole + 20) > 1) faults.push(`${name}: ${whole} LUFS, should be -20`);
      const r = x.map((c) => seam(name, c, seconds)).sort((p, q) => q.here / q.most - p.here / p.most)[0];
      note = `seam step ${r.step.toFixed(2)} of usual, same wave ${r.same.toFixed(0)} dB, spectrum ${r.here.toFixed(1)} (elsewhere to ${r.most.toFixed(1)}) dB`;
    } else {
      if (loudest > -15) faults.push(`${name}: loudest 400 ms at ${loudest} LUFS, limit -16`);
      if (loudest < -17.5 && peak < -4.5) faults.push(`${name}: too quiet (${loudest} LUFS, peak ${peak})`);
      const top = Math.max(...x.map((c) => c.reduce((p, v) => Math.max(p, Math.abs(v)), 0)));
      const at = Math.min(...x.map((c) => c.findIndex((v) => Math.abs(v) > top * 0.01))) / RATE;
      if (at > 0.005) faults.push(`${name}: starts after ${(at * 1000).toFixed(1)} ms`);
      const tail = Math.max(...x.map((c) => c.subarray(seconds * RATE - 240, seconds * RATE).reduce((p, v) => Math.max(p, Math.abs(v)), 0)));
      if (db(tail) > -45) faults.push(`${name}: cut off at the end (${db(tail).toFixed(0)} dB)`);
      note = `starts at ${(at * 1000).toFixed(1)} ms`;
    }
    const entry = listed[name];
    if (!entry || entry.channels !== channels || !(entry.gain > 0 && entry.gain <= 1) || entry.loop !== (isLoop ? seconds : undefined))
      faults.push(`${name}: sounds.json does not match`);
    console.log(`${name.padEnd(9)}${kb.toFixed(0).padStart(5)} KB ${(isLoop ? whole : loudest).toFixed(1).padStart(6)} LUFS ${peak.toFixed(1).padStart(6)} dBTP  ${note}`);
  }
}
for (const f of existsSync(DIR) ? readdirSync(DIR) : [])
  if (f !== "sounds.json" && !(f.replace(/\.m4a$/, "") in { ...LOOPS, ...SHOTS })) faults.push(`${f}: not a known sound`);
if (total > TOTAL_KB) faults.push(`all files together ${total.toFixed(0)} KB, limit ${TOTAL_KB}`);
console.log(`${count} of ${Object.keys(LOOPS).length + Object.keys(SHOTS).length} sounds, ${total.toFixed(0)} KB`);
for (const f of faults) console.error(`FAULT ${f}`);
process.exit(faults.length ? 1 : 0);
