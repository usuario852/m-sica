// Genera el ícono de la app (cartas y mosaico) en SVG y PNG. Figuras originales.
import sharp from "sharp";
import fs from "node:fs";
const tiles = (pad, bg) => {
  const cell = 112, gap = 16, r = (n) => pad + n * (cell + gap);
  const t = (c, rr, cs, rs, fill, rad) => `<rect x="${r(c)}" y="${r(rr)}" width="${cs * cell + (cs - 1) * gap}" height="${rs * cell + (rs - 1) * gap}" rx="${rad}" fill="${fill}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${bg}"/>
${t(0, 0, 2, 2, "#6EA8FF", 40)}${t(2, 0, 1, 1, "#F3F4F6", 24)}${t(2, 1, 1, 1, "#B4B9C2", 24)}${t(0, 2, 3, 1, "#3A3E47", 24)}</svg>`;
};
const normal = tiles(72, "#0C0D10"); // 3*112+2*16 = 368 -> margen 72
fs.writeFileSync("public/icon.svg", normal);
await sharp(Buffer.from(normal)).resize(192, 192).png().toFile("public/icon-192.png");
await sharp(Buffer.from(normal)).resize(512, 512).png().toFile("public/icon-512.png");
await sharp(Buffer.from(normal)).resize(180, 180).png().toFile("public/apple-touch-icon.png");
console.log("íconos listos");
