// Builds per-project thumbnails, then writes lib/generated/media.json ({ thumbs: slug -> Media }). Runs as `prebuild`. Deterministic and idempotent:
// outputs whose inputs have not changed are left untouched.
import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");
const MANIFEST = path.join(ROOT, "lib/generated/media.json");

const THUMB_W = 640;
const WEBP = { quality: 80, effort: 5, smartSubsample: true };

const projects = JSON.parse(await readFile(path.join(ROOT, "content/projects.json"), "utf8"));
const withCover = projects.filter((p) => p.cover && p.cover.src);

const src = (m) => path.join(PUBLIC, m.src.replace(/^\//, ""));
const mtime = async (f) => {
  try {
    return (await stat(f)).mtimeMs;
  } catch {
    return -1;
  }
};

// ---------- thumbnails (every project with a cover) ----------
const thumbs = {};
let thumbsBuilt = 0;
for (const p of withCover) {
  const f = src(p.cover);
  if ((await mtime(f)) < 0) {
    console.warn(`build-media: missing cover for ${p.slug}: ${p.cover.src}`);
    continue;
  }
  const rel = `thumbs/${p.slug}.webp`;
  const out = path.join(PUBLIC, rel);
  if ((await mtime(out)) <= (await mtime(f))) {
    await mkdir(path.dirname(out), { recursive: true });
    await sharp(f).resize({ width: THUMB_W, withoutEnlargement: true }).webp(WEBP).toFile(out);
    thumbsBuilt++;
  }
  const meta = await sharp(out).metadata();
  thumbs[p.slug] = { src: `/${rel}`, alt: p.cover.alt, w: meta.width, h: meta.height };
}

const manifest = { thumbs };
const json = JSON.stringify(manifest, null, 2) + "\n";
let current = "";
try {
  current = await readFile(MANIFEST, "utf8");
} catch {
  current = "";
}
if (current !== json) {
  await mkdir(path.dirname(MANIFEST), { recursive: true });
  await writeFile(MANIFEST, json);
}

console.log(
  `build-media: ${Object.keys(thumbs).length} thumbs (${thumbsBuilt} built), media.json ${current !== json ? "written" : "unchanged"}`,
);
