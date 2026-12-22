// Draws the league's mark for sleeves, caps and helmets onto one small texture:
//   node scripts/broadcast/characters/league-mark/build.mjs
// `sharp` comes with the help site's tools. The tiles are named in `leagueMark.ts`.
import path from "node:path";
import sharp from "sharp";

const HERE = import.meta.dirname;
const OUT = path.resolve(HERE, "../../../../public/broadcast/characters/league-mark.webp");
/** Every drawing ends in this cream, so blurred edges far away keep it instead of a dark halo. */
const EDGE = "#fcebc8";
const WIDTH = 384;
const HEIGHT = 256;
const MARGIN = 4;
const TILES = [
  { file: "sleeve-patch", left: 0, top: 0, size: 256 },
  { file: "cap-two-color", left: 256, top: 0, size: 128 },
  { file: "cap-full-color", left: 256, top: 128, size: 128 },
];

const layers = await Promise.all(
  TILES.map(async ({ file, left, top, size }) => ({
    input: await sharp(path.join(HERE, `${file}.svg`), { density: 288 })
      .resize(size - 2 * MARGIN, size - 2 * MARGIN)
      .png()
      .toBuffer(),
    left: left + MARGIN,
    top: top + MARGIN,
  })),
);
const sheet = { width: WIDTH, height: HEIGHT, channels: 4 };
const drawn = await sharp({ create: { ...sheet, background: "#0000" } })
  .composite(layers)
  .png()
  .toBuffer();
const color = await sharp(drawn).flatten({ background: EDGE }).raw().toBuffer();
const alpha = await sharp(drawn).extractChannel("alpha").raw().toBuffer();
const pixels = Buffer.alloc(WIDTH * HEIGHT * 4);
for (let i = 0; i < WIDTH * HEIGHT; i++) {
  color.copy(pixels, i * 4, i * 3, i * 3 + 3);
  pixels[i * 4 + 3] = alpha[i];
}
const { size } = await sharp(pixels, { raw: sheet })
  .webp({ nearLossless: true, quality: 20, exact: true, effort: 6 })
  .toFile(OUT);
console.log(`${path.relative(process.cwd(), OUT)}: ${size} bytes`);
