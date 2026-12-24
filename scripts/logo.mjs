// Cuts the round logo from the owner's avatar, with extra space around the astronaut: public/avatar.webp. Run: node scripts/logo.mjs
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const SIZE = 320, ART = 300; // the picture fills 94% of the circle; the rest is its own blue, faded in
const svg = (body) => Buffer.from(`<svg width="${SIZE}" height="${SIZE}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`);
const back = svg(`<radialGradient id="g"><stop offset="0" stop-color="#000a4a"/><stop offset=".62" stop-color="#00073a"/><stop offset="1" stop-color="#000424"/></radialGradient><rect width="100%" height="100%" fill="url(#g)"/>`);
const fade = Buffer.from(`<svg width="${ART}" height="${ART}" xmlns="http://www.w3.org/2000/svg"><radialGradient id="m"><stop offset=".72" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><rect width="100%" height="100%" fill="url(#m)"/></svg>`);
const art = await sharp(at("art/avatar.png")).resize(ART, ART).ensureAlpha().composite([{ input: fade, blend: "dest-in" }]).png().toBuffer();
await sharp(back).composite([{ input: art, left: (SIZE - ART) / 2 - 2, top: (SIZE - ART) / 2 - 4 }]).webp({ quality: 92 }).toFile(at("public/avatar.webp"));
