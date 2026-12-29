import sharp from "sharp";
if (process.argv.includes("--room"))
  await sharp(".out/room.png").webp({ quality: 90 }).toFile("assets/room.webp");
let state = 29811;
const rand = () => (state = (state * 16807) % 2147483647) / 2147483647;
const raster = (w, h) => new Uint8Array(w * h * 3);
const size = 180,
  grain = raster(size, size);
for (let i = 0; i < grain.length; i += 3)
  grain[i] = grain[i + 1] = grain[i + 2] = Math.min(255, 76 + rand() * 152 + rand() * 78);
await sharp(grain, { raw: { width: size, height: size, channels: 3 } })
  .webp({ quality: 79 })
  .toFile("assets/grain.webp");
const W = 1650,
  H = 1026,
  sky = raster(W, H);
const scheme = [
  [72, 64, 142],
  [116, 116, 204],
  [175, 178, 234],
  [219, 233, 247],
  [255, 204, 182],
  [255, 187, 172],
  [194, 173, 221],
  [116, 136, 208],
  [72, 64, 118],
];
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const s = x / W,
      t = y / H;
    const v = Math.max(
      0,
      Math.min(7.98, 7.4 * t + 0.64 * Math.cos(4 * s + 3 * t) + 0.18 * Math.sin(t * 7 - s * 6) + 0.61),
    );
    const a = Math.floor(v),
      n = (rand() + rand() - 1) * 12;
    for (let j = 0; j < 3; j++)
      sky[(y * W + x) * 3 + j] = Math.min(255, scheme[a][j] * (1 - v + a) + scheme[a + 1][j] * (v - a) + n);
  }
await sharp(sky, { raw: { width: W, height: H, channels: 3 } })
  .webp({ quality: 77 })
  .toFile("assets/sky.webp");
