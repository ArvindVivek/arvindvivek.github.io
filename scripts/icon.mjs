// Cuts the site icon from the owner's avatar: app/icon.png and app/apple-icon.png. Run: node scripts/icon.mjs
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
// Cropped close to the astronaut, so it still reads in a 16px browser tab.
const avatar = await sharp(at("art/avatar.png")).extract({ left: 214, top: 248, width: 1120, height: 1120 }).png().toBuffer();
for (const [file, px, radius] of [["icon.png", 192, 42], ["apple-icon.png", 180, 0]]) {
  const corners = Buffer.from(`<svg width="${px}" height="${px}"><rect width="${px}" height="${px}" rx="${radius}"/></svg>`);
  const small = await sharp(avatar).resize(px, px).png().toBuffer();
  await sharp(small).composite([{ input: corners, blend: "dest-in" }]).png().toFile(at(`app/${file}`));
}
