// Shrinks what the Blender scripts wrote into art/bake down to public/space.
//   node scripts/pack.mjs needle relay       models (and a .json beside them)
//   node scripts/pack.mjs tex:hull tex:trim  texture sets, at 1k and, when the source is that large, 2k
//   node scripts/pack.mjs astronaut          the astronaut keeps textures of his own
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, prune, quantize, reorder, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

const BAKE = "art/bake", OUT = "public/space", kb = (f) => statSync(f).size >> 10;
// Normals are data, not a picture: they keep the highest quality, or curved metal shows blocks.
const QUALITY = { color: 84, orm: 82, normal: 91, glow: 80 };
await MeshoptEncoder.ready; mkdirSync(`${OUT}/tex`, { recursive: true });
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const webp = (from, to, map, size, alpha) => { let s = sharp(from); if (size) s = s.resize(size, size, { kernel: "lanczos3" }); if (!alpha) s = s.removeAlpha(); return s.webp({ quality: QUALITY[map], smartSubsample: true, effort: 5 }).toFile(to); };

for (const name of process.argv.slice(2)) {
  if (name.startsWith("tex:")) {
    const set = name.slice(4), made = [];
    for (const map of Object.keys(QUALITY)) {
      const from = `${BAKE}/tex/${set}-${map}.png`; if (!existsSync(from)) continue; const { width } = await sharp(from).metadata();
      for (const [label, size] of width >= 2048 ? [["1k", 1024], ["2k", 2048]] : [["1k", width]]) { const to = `${OUT}/tex/${set}-${map}-${label}.webp`; await webp(from, to, map, size, set === "leaf" && map === "color"); made.push(`${map} ${label} ${kb(to)}`); }
    }
    console.log(set, made.join(", "), "KB"); continue;
  }
  const from = `${BAKE}/${name}.glb`, to = `${OUT}/${name}.glb`;
  if (existsSync(`${BAKE}/${name}.json`)) copyFileSync(`${BAKE}/${name}.json`, `${OUT}/${name}.json`);
  if (!existsSync(from)) continue;
  const doc = await io.read(from);
  // Tiling UVs run past 0..1, so they stay floats, rounded to what a 2k picture can show; equal numbers pack small.
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) { const uv = p.getAttribute("TEXCOORD_0"); if (uv) { const a = Float32Array.from(uv.getArray(), (x) => Math.round(x * 2048) / 2048); uv.setArray(a); } }
  await doc.transform(dedup(), weld(), prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }), reorder({ encoder: MeshoptEncoder, target: "size" }), quantize({ pattern: /^(POSITION|NORMAL|COLOR|JOINTS|WEIGHTS)(_\d+)?$/, quantizePosition: 16, quantizeNormal: 10, quantizeColor: 8 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(to, doc);
  const own = []; for (const map of Object.keys(QUALITY)) if (existsSync(`${BAKE}/${name}-${map}.png`)) { await webp(`${BAKE}/${name}-${map}.png`, `${OUT}/${name}-${map}.webp`, map); own.push(kb(`${OUT}/${name}-${map}.webp`)); }
  console.log(name, kb(to), "KB", own.length ? `textures ${own.join("/")} KB` : "");
}
