// Builds the Lobby wall atlases and per-project thumbnails, then writes lib/generated/media.json
// (shape: MediaManifest in lib/contracts.ts). Runs as `prebuild`. Deterministic and idempotent:
// outputs whose inputs have not changed are left untouched.
import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");
const MANIFEST = path.join(ROOT, "lib/generated/media.json");

// Atlas geometry (DESIGN.md §4). Desktop cells are drawn at ~160x100 CSS px (320x200 at DPR 2);
// mobile cells at ~124x77 CSS px (186x116 at the 1.5 DPR cap), so both cell sizes stay above 1:1.
const ATLASES = {
  desktop: { file: "wall/wall-48.webp", w: 2048, cellW: 340, cellH: 212, cols: 6, rows: 8 },
  mobile: { file: "wall/wall-32.webp", w: 1024, cellW: 256, cellH: 160, cols: 4, rows: 8 },
};
const THUMB_W = 640;
const WEBP = { quality: 80, effort: 5, smartSubsample: true };
// Wall tiles must be real screens: landscape enough to survive a 16:10 crop, big enough to stay
// sharp in a 340px cell, and not a logo or a devpost cover card.
const MIN_ASPECT = 1.2;
const MIN_W = 500;
const WALL_KINDS = new Set(["kitchenlabs", "product", "company", "hackathon"]);
const SKIP_NAME = /logo|devpost-cover|og-image/i;

const projects = JSON.parse(await readFile(path.join(ROOT, "content/projects.json"), "utf8"));
const ranked = [...projects].sort((a, b) => a.rank - b.rank || b.year - a.year);
const withCover = ranked.filter((p) => p.cover && p.cover.src);

const src = (m) => path.join(PUBLIC, m.src.replace(/^\//, ""));
const mtime = async (f) => {
  try {
    return (await stat(f)).mtimeMs;
  } catch {
    return -1;
  }
};

let prev = null;
try {
  prev = JSON.parse(await readFile(MANIFEST, "utf8"));
} catch {
  prev = null;
}

// ---------- wall selection ----------
// Every cover first, by rank, then each project's next screens in turn, so the wall fills its cells
// with different pictures before any repeats.
const wallProjects = ranked.filter((p) => WALL_KINDS.has(p.kind));
const depth = Math.max(...wallProjects.map((p) => p.gallery.length));
const eligible = [];
for (let i = 0; i <= depth; i++) {
  for (const p of wallProjects) {
    const m = i === 0 ? p.cover : p.gallery[i - 1];
    if (!m?.src || SKIP_NAME.test(m.src)) continue;
    const f = src(m);
    if ((await mtime(f)) < 0) continue;
    const meta = await sharp(f).metadata();
    if (meta.width < MIN_W || meta.width / meta.height < MIN_ASPECT) continue;
    eligible.push({ p, file: f });
  }
}

async function buildAtlas(key) {
  const a = ATLASES[key];
  const cells = a.cols * a.rows;
  const picks = eligible.slice(0, cells);
  const h = a.rows * a.cellH;
  const out = path.join(PUBLIC, a.file);
  const tiles = picks.map(({ p }, cell) => ({ slug: p.slug, name: p.name, accent: p.accent, cell }));
  const atlas = { src: `/${a.file}`, w: a.w, h, cellW: a.cellW, cellH: a.cellH, cols: a.cols };

  const outTime = await mtime(out);
  const sameTiles = JSON.stringify(prev?.wall?.[key]) === JSON.stringify(tiles);
  const newest = Math.max(...(await Promise.all(picks.map(({ file }) => mtime(file)))), await mtime(fileURLToPath(import.meta.url)));
  if (sameTiles && outTime > newest) return { tiles, atlas, built: false };

  const composites = await Promise.all(
    picks.map(async ({ file }, i) => ({
      input: await sharp(file).resize(a.cellW, a.cellH, { fit: "cover", position: "centre" }).toBuffer(),
      left: (i % a.cols) * a.cellW,
      top: Math.floor(i / a.cols) * a.cellH,
    })),
  );
  await mkdir(path.dirname(out), { recursive: true });
  await sharp({ create: { width: a.w, height: h, channels: 3, background: "#0B0A09" } })
    .composite(composites)
    .webp(WEBP)
    .toFile(out);
  return { tiles, atlas, built: true };
}

const desktop = await buildAtlas("desktop");
const mobile = await buildAtlas("mobile");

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

const manifest = {
  wall: {
    desktop: desktop.tiles,
    mobile: mobile.tiles,
    atlas: { desktop: desktop.atlas, mobile: mobile.atlas },
  },
  thumbs,
};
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
  `build-media: wall ${desktop.tiles.length} desktop / ${mobile.tiles.length} mobile tiles ` +
    `(atlases ${desktop.built || mobile.built ? "built" : "unchanged"}), ` +
    `${Object.keys(thumbs).length} thumbs (${thumbsBuilt} built), media.json ${current !== json ? "written" : "unchanged"}`,
);
