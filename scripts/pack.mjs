// Shrinks the baked objects in art/bake into public/space. Run after art/models/bake-all.sh: node scripts/pack.mjs [names...]
import { existsSync, statSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

const names = process.argv.length > 2 ? process.argv.slice(2) : ["astronaut", "ship", "rocket", "rock"];
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
for (const name of names) {
  if (!existsSync(`art/bake/${name}.glb`)) continue;
  const doc = await io.read(`art/bake/${name}.glb`);
  await doc.transform(dedup(), weld(), prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await io.write(`public/space/${name}.glb`, doc);
  // Normals are data, not a picture: they keep the highest quality, or curved metal shows blocks.
  for (const [map, quality] of [["color", 86], ["orm", 86], ["normal", 93], ["glow", 80]]) await sharp(`art/bake/${name}-${map}.png`).removeAlpha().webp({ quality, smartSubsample: true, effort: 5 }).toFile(`public/space/${name}-${map}.webp`);
  console.log(name, ["glb"].map((x) => statSync(`public/space/${name}.${x}`).size >> 10).join(), "KB,", ["color", "orm", "normal", "glow"].map((m) => statSync(`public/space/${name}-${m}.webp`).size >> 10).join("/"), "KB");
}
