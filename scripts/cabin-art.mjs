// A winter journal. Each sample is one pixel, enlarged by the viewer without smoothing.
import sharp from "sharp";
const width = 550,
  height = 342,
  raw = Buffer.alloc(width * height * 3);
let state = 13579;
const rand = () => (state = (state * 16807) % 2147483647) / 2147483647;
const r = (a, b) => a + (b - a) * rand();
const int = (a, b) => Math.floor(r(a, b + 1));
const pick = (arr) => arr[int(0, arr.length - 1)];
const clamp = (t) => Math.max(0, Math.min(1, t));
const colors = new Map();
function rgb(c) {
  if (typeof c !== "string") return c;
  if (!colors.has(c))
    colors.set(
      c,
      [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)),
    );
  return colors.get(c);
}
function mix(a, b, t) {
  a = rgb(a);
  b = rgb(b);
  t = clamp(t);
  return a.map((n, i) => n + (b[i] - n) * t);
}
function pixel(x, y, c, opacity = 1) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= width || y >= height) return;
  const i = (y * width + x) * 3;
  let col = rgb(c);
  for (let a = 0; a < 3; a++) raw[i + a] = Math.round(raw[i + a] * (1 - opacity) + col[a] * opacity);
}
function get(x, y) {
  const i = (width * Math.round(y) + Math.round(x)) * 3;
  return raw.subarray(i, i + 3);
}
function rect(x, y, w, h, c, op = 1) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) pixel(i, j, c, op);
}
function line(x, y, x1, y1, c, op = 1) {
  const n = Math.max(Math.abs(x1 - x), Math.abs(y1 - y), 1);
  for (let i = 0; i <= n; i++) pixel(x + (i / n) * (x1 - x), y + (i / n) * (y1 - y), c, op);
}
function oval(x, y, rx, ry, c, op = 1) {
  for (let i = -Math.floor(ry); i <= ry; i++) {
    const w = Math.round(rx * Math.sqrt(1 - (i * i) / ry / ry));
    rect(x - w, y + i, w * 2 + 1, 1, c, op);
  }
}
function glow(x, y, rx, ry, c, op) {
  for (let dy = -ry; dy <= ry; dy++)
    for (let dx = -rx; dx <= rx; dx++) {
      const f = 1 - ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
      if (f > 0) pixel(x + dx, y + dy, c, op * f * f);
    }
}
function grad(stops, y) {
  let i = 1;
  while (i < stops.length - 1 && stops[i][0] < y) i++;
  const [a, c] = stops[i - 1],
    [b, d] = stops[i];
  return mix(c, d, (y - a) / (b - a));
}
function profile(points, rough = 1) {
  const value = [];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1],
      [x1, y1] = points[i];
    function segment(x, y, u, v) {
      if (u - x < 2) {
        value[x] = Math.floor(y);
        value[u] = Math.floor(v);
        return;
      }
      let t = Math.floor((u + x) / 2),
        z = y + ((v - y) * (t - x)) / (u - x) + Math.sqrt(u - x) * r(-rough, rough);
      segment(x, y, t, z);
      segment(t, z, u, v);
    }
    segment(x0, y0, x1, y1);
  }
  return value;
}
function star(x, y, z, c) {
  pixel(x, y, c);
  if (z > 0) {
    for (let i = 1; i <= z; i++) {
      const a = i === z ? 0.52 : 1;
      pixel(x - i, y, c, a);
      pixel(x + i, y, c, a);
      pixel(x, y - i, c, a);
      pixel(x, y + i, c, a);
    }
  }
  if (z >= 2) {
    pixel(x, y - z - 1, c, 0.65);
    pixel(x, y + z + 1, c, 0.65);
    glow(x, y, 7, 7, c, 0.18);
  }
}
// Clear twilight, with a bank of illuminated cirrus clouds.
const sky = [
  [0, "181948"],
  [37, "3f3982"],
  [69, "7654ac"],
  [94, "b560a3"],
  [118, "ed8189"],
  [136, "ffb381"],
  [163, "fcbd99"],
  [204, "fe9b96"],
];
for (let y = 0; y < 215; y++)
  for (let x = 0; x < width; x++) {
    const hy = y + 8 * Math.cos((x - 364) / 68);
    const base = grad(sky, Math.floor(hy / 2) * 2);
    pixel(x, y, mix(base, "ffc276", 0.3 * Math.max(0, 1 - Math.hypot((x - 356) / 119, (y - 125) / 82)) ** 2));
  }
for (let i = 0; i < 358; i++) {
  const x = int(0, width - 1),
    y = int(0, 102);
  pixel(x, y, pick(["ffeac1", "ecd5ff", "ffeaed"]), r(0.2, 1.05) * (1 - (0.68 * y) / 102));
}
for (const [x, y, z] of [
  [370, 18, 1],
  [432, 54, 1],
  [274, 24, 1],
  [314, 51, 2],
  [397, 87, 1],
  [478, 31, 2],
  [218, 64, 1],
  [473, 13, 1],
  [160, 16, 2],
  [93, 56, 1],
  [410, 27, 1],
  [284, 93, 1],
])
  star(x, y, z, "fff2cd");
for (let i = 0; i < 44; i++) pixel(435 - i, 25 + Math.floor(i * 0.38), "ffebd9", (i / 44) ** 1.85);
star(392, 41, 1, "fff8dc");
glow(349, 124, 99, 71, "ff985b", 0.45);
glow(349, 124, 56, 52, "ffcb65", 0.61);
oval(349, 124, 30, 30, "ffd378", 0.21);
oval(349, 124, 23, 23, "ffe58a", 0.28);
oval(349, 124, 17, 17, "fff3b1");
oval(349, 124, 16, 16, "fff4cb");
function cloud(x, y, len, depth, c1, c2) {
  for (let i = 0; i < len * 0.66; i++) {
    const a = r(-1, 1),
      k = depth * (1 - a * a),
      px = x + len * a;
    const py = Math.round(y - a * 1.1 - k * r(0, 0.8));
    rect(px, py, int(3, 14), int(1, 1 + Math.ceil(k * 0.36)), c1, 0.87);
  }
  for (let i = 0; i < len / 4; i++) rect(x + r(-len, len), y + int(-1, 3), int(2, 21), 1, c2, 0.8);
}
cloud(507, 72, 65, 11, "80519c", "af629d");
cloud(267, 88, 37, 8, "c46ea7", "ef87a0");
cloud(316, 104, 26, 2, "ff9c91", "ffc28e");
cloud(415, 98, 33, 5, "ef829c", "ffa38f");
cloud(318, 134, 42, 3, "ffb773", "ffd48b");
cloud(385, 127, 22, 2, "ffc17e", "ffed9d");
cloud(119, 119, 84, 12, "df759b", "ffac9e");
// Distant sawtooth ridges. Each ridge has a slope, snow patches, and tapering gullies.
function rocks(points, base, shade, snow, dim, rough = 1) {
  const peak = profile(points, rough);
  for (let x = 0; x < width; x++) {
    const y = peak[x];
    const slope = peak[Math.min(width - 1, x + 5)] - peak[Math.max(0, x - 6)];
    const light = slope > 0;
    for (let j = 0; j < 90; j++) {
      const m = j + Math.sin(x * 0.17 + j * 0.27) * 2.8 + Math.sin(x * 0.63 + j * 0.5);
      const col = light ? shade : base;
      pixel(x, y + j, m < 4 + Math.max(0, 150 - y) * 0.38 ? (light ? dim : snow) : col);
    }
  }
  for (let i = 0; i < width * 0.37; i++) {
    const x = int(0, width - 1),
      y = peak[x],
      dir = x % 11 < 5 ? -1 : 1;
    const l = int(4, 26),
      c = pick([shade, dim, base]);
    for (let j = 1; j < l; j++) {
      const px = x + Math.round(j * dir * 0.51 + Math.sin(j * 0.57) * 1.5),
        py = y + j;
      if (py > peak[px]) rect(px, py, Math.ceil((l - j) * 0.17), 1, c, 0.66);
    }
  }
  return peak;
}
rocks(
  [
    [0, 117],
    [134, 106],
    [247, 131],
    [277, 107],
    [314, 151],
    [329, 141],
    [352, 160],
    [390, 113],
    [405, 133],
    [489, 112],
    [549, 148],
  ],
  "ba749e",
  "a95e99",
  "ffd59d",
  "ea8c91",
);
rocks(
  [
    [0, 110],
    [138, 158],
    [224, 118],
    [253, 101],
    [272, 121],
    [305, 146],
    [318, 143],
    [350, 169],
    [370, 158],
    [398, 141],
    [416, 114],
    [440, 89],
    [458, 108],
    [467, 101],
    [523, 145],
    [549, 124],
  ],
  "8b5a99",
  "674487",
  "ffa78d",
  "bf739e",
  0.94,
);
rocks(
  [
    [0, 143],
    [140, 162],
    [234, 113],
    [271, 146],
    [293, 151],
    [310, 171],
    [345, 181],
    [386, 163],
    [410, 151],
    [430, 164],
    [477, 126],
    [503, 156],
    [549, 121],
  ],
  "604289",
  "4e3a79",
  "ca7dab",
  "925794",
  0.95,
);
glow(350, 145, 107, 49, "ffa17e", 0.29);
// Fir trees in overlapping banks, from distant cobalt to deep indigo in the foreground.
function fir(x, y, h, col, lit, cap = null) {
  const a = h * r(0.115, 0.205);
  const base = y - h;
  rect(x, base, 1, h, col);
  for (let t = 1; t <= Math.floor(h / 75); t++) {
    const start = 0.2 + (0.52 * t) / Math.floor(h / 75);
    rect(x - t, base + h * start, 1 + 2 * t, h * (1 - start), col);
  }
  const bands = Math.max(4, Math.round(h / 11));
  for (let k = 0; k < bands; k++) {
    const t = (k + 1) / (bands + 1),
      mid = base + Math.floor(h * (0.037 + t * 0.83)),
      w = a * t ** 0.8;
    const rise = Math.ceil(h / (bands + 1));
    for (const side of [-1, 1]) {
      const length = w * r(0.78, 1.16);
      for (let i = 0; i <= length; i++) {
        const u = i / length,
          top = Math.floor(mid - rise * 0.85 + u * rise * 1.3 + r(-0.55, 0.55));
        const d = Math.round((1 - u) * rise + rise * 0.35 + r(0, h * 0.025));
        rect(x + i * side, top, 1, d, col);
        if (lit && side === -1) rect(x + i * side, top, 1, 1 + Math.floor(d * r(0.1, 0.6)), lit, 0.86);
        if (cap && i > 0 && i !== length)
          rect(x + i * side, top - 1, 1, 1 + Math.floor(h / 75), cap, r(0.24, 0.91));
        if (h > 26 && rand() < 0.26) rect(x + i * side, top + d - 2, 1, int(2, Math.ceil(h * 0.05)), col);
      }
    }
  }
}
function forest(points, c1, c2, min, max) {
  const ground = profile(points, 0.34);
  for (let x = 0; x < width; x++) {
    rect(x, ground[x], 1, 95, c1);
    const h = int(min, max);
    fir(x, ground[x] + 1, h, c1, rand() < 0.6 ? c2 : null);
  }
}
forest(
  [
    [0, 167],
    [267, 163],
    [326, 187],
    [370, 185],
    [433, 164],
    [549, 169],
  ],
  "463475",
  "704486",
  3,
  10,
);
forest(
  [
    [0, 175],
    [265, 163],
    [330, 193],
    [392, 187],
    [448, 174],
    [549, 145],
  ],
  "34275f",
  "503875",
  4,
  18,
);
forest(
  [
    [0, 199],
    [257, 164],
    [309, 198],
    [348, 203],
    [419, 188],
    [456, 194],
    [549, 136],
  ],
  "261f53",
  "3b2b65",
  6,
  25,
);
for (let x = 0; x < 550; x++) {
  const bottom = 205;
  for (let y = bottom; y < 287; y++) {
    const v = y - bottom,
      py = bottom - 1 - Math.floor(v * 0.9),
      px = Math.min(549, Math.max(0, x + int(-2, 2)));
    const a = clamp(Math.abs(x - 346) / (18 + v * 1.46));
    pixel(
      x,
      y,
      mix(
        mix(
          grad(
            [
              [0, "fc8890"],
              [20, "c866aa"],
              [64, "453680"],
            ],
            v,
          ),
          get(px, py),
          0.32,
        ),
        get(px, py),
        0.78 * a,
      ),
    );
  }
}
for (let i = 0; i < 820; i++) {
  const x = r(265, 439),
    y = r(205, 282);
  const w = r(1, 8);
  rect(
    x,
    y,
    w,
    1,
    Math.abs(x - 344) < r(3, 17) ? pick(["ffe69d", "ff9889"]) : pick(["5f5ba7", "281e49", "d076ad"]),
    r(0.25, 0.78),
  );
}
function drift(points, base, light) {
  const ys = profile(points, 0.27);
  for (let x = 0; x < width; x++) {
    const y = ys[x];
    rect(x, y, 1, height - y, base);
    rect(x, y, 1, 2 + Math.floor(3 * Math.sin(x * 0.05) + 3), light);
  }
  return ys;
}
drift(
  [
    [0, 248],
    [264, 246],
    [301, 260],
    [335, 253],
    [392, 231],
    [496, 206],
    [549, 219],
  ],
  "6360b1",
  "baa0d3",
);
drift(
  [
    [0, 270],
    [260, 255],
    [318, 268],
    [378, 245],
    [420, 232],
    [488, 222],
    [549, 217],
  ],
  "5955a3",
  "9a92d7",
);
for (let i = 0; i < 280; i++) {
  const x = int(337, 549),
    y = int(229, 286);
  if (y > 263 - (x - 337) * 0.25) rect(x, y, r(2, 8), 1, pick(["7875bc", "a59bdc", "313170"]), r(0.24, 0.53));
}
for (const [x, y, h] of [
  [488, 225, 129],
  [473, 235, 70],
  [401, 229, 68],
  [507, 225, 121],
  [385, 232, 47],
  [360, 236, 36],
  [377, 236, 65],
  [459, 213, 38],
])
  fir(x, y, h, "1c1c46", "423472", "8275b5");
glow(442, 228, 70, 19, "ff9982", 0.36);
oval(431, 239, 58, 4, "414081", 0.84);
oval(420, 240, 41, 3, "7068b2");
// Snow-covered log cabin.
const wall = "2f1e41",
  eave = "1d163a";
for (let x = 389; x < 450; x++) {
  const top = 184 + Math.abs(x - 419);
  rect(x, top, 1, 238 - top, wall);
}
rect(447, 205, 28, 30, "432340");
for (let i = 0; i < 14; i++) {
  const y = 234 - i * 3;
  const inset = Math.max(0, 214 - y);
  rect(388 + inset, y, 62 - 2 * inset, 2, pick(["653041", "533052", "572748"]));
  rect(449, y, 26, 2, pick(["332043", "4c2b47"]));
}
rect(393, 213, 2, 25, eave);
rect(445, 211, 4, 29, eave);
rect(472, 208, 3, 28, eave);
rect(397, 234, 50, 5, eave);
rect(413, 213, 12, 25, eave);
rect(414, 214, 10, 23, "743638");
rect(415, 215, 8, 22, "48213c");
pixel(421, 230, "ffda7d");
function pane(x, y, w, h) {
  rect(x - 2, y - 2, w + 4, h + 5, eave);
  rect(x - 1, y - 1, w + 2, h + 2, "cd5130");
  rect(x, y, w, h, "ffb032");
  rect(x + 1, y + 1, w - 2, h - 2, "fff197");
  rect(x, y, w, 2, "ff8019");
  rect(x + Math.floor(w / 2), y, 1, h, "7b3326");
  rect(x, y + Math.floor(h / 2), w, 1, "a6441d");
  rect(x - 2, y + h + 1, w + 4, 2, "ffb97a");
  glow(x + w / 2, y + h * 0.5, w * 1.9, h * 1.4, "ff862b", 0.23);
}
pane(397, 217, 11, 12);
pane(430, 217, 11, 12);
pane(415, 197, 8, 9);
pane(455, 216, 7, 10);
pane(465, 216, 5, 10);
pane(416, 216, 6, 6);
for (let i = 0; i < 4; i++) {
  rect(408 - i, 237 + i * 2, 22 + 2 * i, 2, "51314c");
  rect(408 - i, 237 + i * 2, 22 + 2 * i, 1, "ffaf70");
}
for (let x = 0; x < 37; x++) {
  const y = 175 + x;
  rect(418 + x, y, 31, 6, eave);
  rect(418 + x, y - 4, 31, 5, "9f8ac4");
  rect(415 - x, y - 2, 9, 7, eave);
  rect(414 - x, y - 4, 7, 4, "d4b8dc");
}
for (let i = 0; i < 31; i++) {
  rect(452 + i, 207, 1, 5 + int(0, 3), eave);
  rect(452 + i, 203, 1, 5 + int(0, 2), "c0abd9");
}
for (let x = 0; x < 36; x++) {
  rect(418 + x, 172 + x, 6, 5, "7e6aae");
  rect(418 + x, 172 + x, 4, 2, "e6b3cd");
  rect(418 + x, 172 + x, 3, 1, "ffe2ce");
  rect(414 - x, 171 + x, 5, 3, "ffcfbe");
}
line(419, 177, 451, 209, "723e50");
line(418, 178, 385, 211, "a94c41");
rect(441, 159, 9, 30, "291b40");
rect(442, 160, 2, 28, "974f57");
rect(440, 157, 11, 3, eave);
rect(439, 156, 13, 2, "efbed9");
for (const [x, y, n] of [
  [455, 209, 5],
  [461, 210, 2],
  [470, 210, 4],
  [474, 210, 3],
  [387, 209, 4],
  [445, 203, 2],
]) {
  rect(x, y, 1, n, "c8acdc");
  pixel(x, y + n, "ffdebb");
}
for (let i = 0; i < 50; i++) {
  const t = i / 50;
  const x = 445 + Math.sin(t * 7) * 4 + 30 * t * t;
  oval(x, 155 - i, 1 + t * 5, 1, "ffd8d4", 0.51 - 0.5 * t);
}
for (const x of [393, 445]) {
  rect(x, 225, 2, 12, "1c1732");
  rect(x - 1, 224, 4, 2, "ffd589");
}
for (let i = 0; i < 4; i++) {
  let x = i === 0 ? 398 : 428 + (i - 1) * 11;
  rect(x, 228, 2, 11, eave);
  rect(x - 1, 228, 4, 2, "e19478");
}
rect(389, 229, 21, 2, "773941");
rect(389, 228, 21, 1, "f3a481");
rect(430, 229, 23, 2, "773941");
rect(430, 228, 23, 1, "fab075");
glow(418, 218, 58, 36, "ff6120", 0.18);
glow(419, 244, 27, 8, "ffa957", 0.56);
glow(434, 236, 15, 4, "ff8027", 0.38);
for (let i = 0; i < 19; i++) {
  const y = 245 + i * 2.7;
  const x = 420 - 22 * Math.sin(i / 3) + (i % 2) * 4;
  oval(x, y, 1 + i * 0.054, 1, "393769", 0.82);
  rect(x - 1, y - 1, 3, 1, "d59ec6", 0.82);
}
for (const [x, y, h] of [
  [517, 260, 184],
  [541, 281, 139],
  [511, 297, 113],
  [482, 272, 40],
  [351, 262, 23],
  [315, 273, 33],
  [256, 257, 81],
])
  fir(x, y, h, "181938", "352556", "71629c");
drift(
  [
    [0, 281],
    [231, 204],
    [268, 259],
    [359, 299],
    [439, 286],
    [514, 243],
    [549, 237],
  ],
  "333271",
  "6864a6",
);
for (const [x, y, h] of [
  [277, 269, 122],
  [297, 307, 98],
  [247, 284, 180],
  [305, 277, 49],
  [499, 299, 68],
  [534, 317, 178],
  [545, 316, 302],
  [11, 298, 323],
  [65, 314, 285],
])
  fir(x, y, h, "111332", "25204e", "4f427e");
drift(
  [
    [0, 226],
    [211, 226],
    [296, 310],
    [383, 325],
    [459, 307],
    [503, 276],
    [549, 279],
  ],
  "181a41",
  "383375",
);
for (let i = 0; i < 95; i++) {
  const x = int(0, 550),
    y = int(277, 350);
  if (get(x, y).length && get(x, y)[0] < 40) rect(x, y, int(1, 5), 1, "8d6ca7", r(0.14, 0.37));
}
for (let i = 0; i < 322; i++) {
  const x = int(0, 550),
    y = int(56, 335);
  pixel(x, y, "ffe7e6", r(0.18, 0.93));
  if (i % 11 === 0) pixel(x + 1, y, "ffefef", 0.53);
}
await sharp(raw, { raw: { width, height, channels: 3 } })
  .webp({ lossless: true })
  .toFile("assets/cabin.webp");
