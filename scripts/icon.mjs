// Cuts the site icon from the astronaut's helmet: app/icon.png and app/apple-icon.png. Run: node scripts/icon.mjs
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
// Cropped to the helmet, so the gold visor still reads in a 16px browser tab.
const helmet = await sharp(at("art/helmet.png")).extract({ left: 62, top: 62, width: 900, height: 900 }).png().toBuffer();
for (const [file, px, radius] of [["icon.png", 192, 42], ["apple-icon.png", 180, 0]]) {
  const corners = Buffer.from(`<svg width="${px}" height="${px}"><rect width="${px}" height="${px}" rx="${radius}"/></svg>`);
  const small = await sharp(helmet).resize(px, px).png().toBuffer();
  await sharp(small).composite([{ input: corners, blend: "dest-in" }]).png().toFile(at(`app/${file}`));
}
