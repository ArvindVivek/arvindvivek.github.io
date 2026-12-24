// Cuts the site icon from the owner's avatar: app/icon.png and app/apple-icon.png. Run: node scripts/icon.mjs
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
// A small astronaut in deep blue space (owner, 2026-12-24): the whole picture, its edge faded into a blue of its own.
const SIZE = 640, ART = 610, svg = (n, body) => Buffer.from(`<svg width="${n}" height="${n}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`);
const back = svg(SIZE, '<radialGradient id="g"><stop offset="0" stop-color="#000d5c"/><stop offset=".6" stop-color="#000a4c"/><stop offset="1" stop-color="#000632"/></radialGradient><rect width="100%" height="100%" fill="url(#g)"/>');
const fade = svg(ART, '<radialGradient id="m"><stop offset=".62" stop-color="#fff"/><stop offset=".98" stop-color="#fff" stop-opacity="0"/></radialGradient><rect width="100%" height="100%" fill="url(#m)"/>');
const art = await sharp(at("art/avatar.png")).resize(ART, ART).ensureAlpha().composite([{ input: fade, blend: "dest-in" }]).png().toBuffer();
const picture = await sharp(back).composite([{ input: art, left: 11, top: 7 }]).png().toBuffer();
for (const [file, px, radius] of [["icon.png", 192, 42], ["apple-icon.png", 180, 0]]) {
  const small = await sharp(picture).resize(px, px).png().toBuffer();
  await sharp(small).composite([{ input: svg(px, `<rect width="${px}" height="${px}" rx="${radius}"/>`), blend: "dest-in" }]).png().toFile(at(`app/${file}`));
}
