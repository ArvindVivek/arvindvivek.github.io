// Checks packed models against DESIGN.md section 7. Run: node scripts/check-models.mjs [needle relay ...]  (default: every model there)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dequantize } from "@gltf-transform/functions";
import { MeshoptDecoder } from "meshoptimizer";

const SLOTS = "hull hullblack mech trim stone rock floor bark leaf foil solar glass water film lampgold lampice void".split(" "), PREFIX = /^(PV_|LT_|NZ_|CB_|CS_|CC_|TR_|VL_|SEAT$)/;
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)), lods = (p, ...n) => n.map((k) => `${p}_LOD${k}`);
/** needs: names that must be there; tris: the most triangles a mesh may have, by pattern; kb: the largest file. */
const FILES = {
  "leviathan-far": { needs: [...many(7, (i) => `s${i}_LOD1`), "ship_LOD2", "TR_wake"], tris: [[/_LOD1/, 8000], [/ship/, 10000]], kb: 860 },
  leviathan: { needs: [...many(7, (i) => `s${i}_LOD0`), "hangar_LOD0", "PV_fin", "LT_hangar1", "LT_hangar2", "LT_hangar3", "VL_hangar", "TR_hangar", "TR_trench"], tris: [[/^s\d/, 30000], [/hangar/, 24000]], kb: 2600 },
  "leviathan-in": { needs: ["hall_LOD0", "corea_LOD0", "coreb_LOD0", "crew_LOD0", "bridge_LOD0", ...[1, 2].flatMap((d) => [`PV_door${d}l`, `PV_door${d}r`, `door${d}l_LOD0`, `door${d}r_LOD0`, `TR_door${d}`]), ...many(12, (i) => `f${String(i).padStart(2, "0")}_LOD0`), "TR_hall", "TR_core", "TR_bridge", "VL_core", "VL_bridge", ...["hall", "core", "bridge"].flatMap((r) => many(3, (i) => `LT_${r}${i + 1}`))], tris: [[/^(hall|core|crew|bridge)/, 30000], [/^f\d/, 500]], all: 125000, kb: 2200 },
  kit: { needs: many(30, (i) => `k${String(i).padStart(2, "0")}_LOD0`), all: 7000, kb: 115 }, // about half of it is the file listing 30 separate parts
  needle: { needs: [...lods("body", 0, 1, 2), "PV_canopy", "PV_radl", "PV_radr", "NZ_l", "NZ_r", "TR_board", "SEAT"], all: 74000, kb: 850 },
  relay: { needs: [...lods("mast", 0, 1), "PV_dish", ...lods("dish", 0, 1), "NZ_beam", "TR_wake"], all: 42000, kb: 480 }, "relay-far": { needs: ["relay_LOD2"], all: 1000, kb: 25 },
  suitkit: { needs: ["pack", "bootl", "bootr", "palml", "palmr", ..."packl packr ul ur dl dr bootl bootr palml palmr".split(" ").map((n) => `NZ_${n}`)], all: 8000, kb: 110 },
  gate: { needs: [..."abc"].flatMap((b) => lods(`block${b}`, 0, 1)).concat("stone_LOD0", "PV_inner", "inner_LOD0", "film_LOD0", "TR_film"), all: 60500, kb: 680 }, "gate-far": { needs: ["gate_LOD2"], all: 2000, kb: 40 },
  garden: { needs: ["rock_LOD0", "arch_LOD0", "glass_LOD0", "pool_LOD0", ..."abc".split("").flatMap((t) => lods(`tree${t}`, 0, 1)), "LT_pool1", "LT_pool2", "LT_pool3", "VL_dome", "TR_inside"], all: 143000, kb: 1500 }, "garden-far": { needs: ["rock_LOD1", "arch_LOD1"], all: 10000, kb: 120 },
  rocks: { needs: many(5, (i) => lods(`r${i}`, 0, 1, 2)).flat(), all: 31500, kb: 360 },
};
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
let bad = 0; const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(FILES).filter((n) => existsSync(`public/space/${n}.glb`));
for (const name of names) {
  const spec = FILES[name], file = `public/space/${name}.glb`, wrong = []; if (!spec) { console.log(`${name}: not a model in DESIGN.md`); bad++; continue; } if (!existsSync(file)) { console.log(`${name}: missing`); bad++; continue; }
  const doc = await io.read(file); await doc.transform(dequantize()); const nodes = doc.getRoot().listNodes(), have = new Set(nodes.map((n) => n.getName())); let all = 0, solid = 0;
  for (const n of spec.needs) if (!have.has(n)) wrong.push(`no ${n}`);
  for (const n of nodes) {
    const id = n.getName(), mesh = n.getMesh(); if (/\.\d+$/.test(id)) wrong.push(`${id}: numbered name`); if (/^C[BSC]_/.test(id)) solid++;
    if (!mesh) { if (!PREFIX.test(id) && !/^(kit|root)$/.test(id)) wrong.push(`${id}: unknown empty`); continue; }
    if (n.listChildren().length) wrong.push(`${id}: a mesh with children`); let tris = 0; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let uvMost = 0;
    for (const p of mesh.listPrimitives()) {
      const s = p.getMaterial()?.getName(); if (!SLOTS.includes(s)) wrong.push(`${id}: slot ${s}`); const pos = p.getAttribute("POSITION"), uv = p.getAttribute("TEXCOORD_0"); tris += (p.getIndices()?.getCount() ?? pos.getCount()) / 3;
      if (!uv) wrong.push(`${id}/${s}: no UVs`); else for (const x of uv.getArray()) uvMost = Math.max(uvMost, Math.abs(x)); if (!p.getAttribute("COLOR_0") && !["water", "film", "glass"].includes(s)) wrong.push(`${id}/${s}: no vertex color`);
      const a = pos.getMinNormalized([]), b = pos.getMaxNormalized([]); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], a[i]); hi[i] = Math.max(hi[i], b[i]); } if (pos.getArray().some((x) => !Number.isFinite(x))) wrong.push(`${id}: broken point`);
    }
    all += tris; const cap = spec.tris?.find(([r]) => r.test(id))?.[1]; if (cap && tris > cap) wrong.push(`${id}: ${tris} triangles, over ${cap}`); if (uvMost > 64) wrong.push(`${id}: UVs reach ${uvMost.toFixed(0)}`);
    if (!/(_LOD2|ship_|gate_|rock_|film)/.test(id) && Math.max(...hi.map((x, i) => x - lo[i])) > 100) wrong.push(`${id}: over 100 m long`);
  }
  if (spec.all && all > spec.all) wrong.push(`${all} triangles, over ${spec.all}`); if (solid > 160) wrong.push(`${solid} colliders`); const kb = statSync(file).size / 1024; if (kb > spec.kb) wrong.push(`${kb.toFixed(0)} KB, over ${spec.kb}`);
  const json = `public/space/${name}.json`; if (existsSync(json)) { const d = JSON.parse(readFileSync(json, "utf8")); for (const s of d.sets) if (s.m.length % 10 || s.m.some((x) => !Number.isFinite(x))) wrong.push(`json ${s.node}: bad numbers`); }
  console.log(`${name}: ${wrong.length ? "WRONG" : "ok"}, ${all} triangles, ${kb.toFixed(0)} KB, ${solid} colliders`); for (const w of wrong.slice(0, 20)) console.log("  -", w); bad += wrong.length;
}
const CAP = { "1k": 580, "2k": 2050 }; if (process.argv.length < 3 && existsSync("public/space/tex")) { const sets = {}; for (const f of readdirSync("public/space/tex")) { const [, set, map, size] = f.match(/^(\w+)-(\w+)-(\w+)\.webp$/) ?? []; if (set && map !== "glow") (sets[`${set} ${size}`] ??= []).push(statSync(`public/space/tex/${f}`).size / 1024); } for (const [k, v] of Object.entries(sets)) { const sum = v.reduce((a, b) => a + b, 0), cap = CAP[k.split(" ")[1]]; console.log(`set ${k}: ${sum.toFixed(0)} KB${cap && sum > cap ? ` WRONG, over ${cap}` : ""}`); if (cap && sum > cap) bad++; } }
process.exit(bad ? 1 : 0);
