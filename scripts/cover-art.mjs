/** Offline cover prints for ordnNote. Run with node scripts/cover-art.mjs [ink|chrome|paper]. */
import sharp from "sharp";
import { fileURLToPath } from "node:url";

const W = 1800,
  H = 400;
const { floor, min, max, abs, sin, cos, exp, hypot, PI } = Math;
const clamp = (x, a = 0, b = 1) => max(a, min(b, x));
const mix = (x, y, t) => x + (y - x) * t;
const cubic = (t) => t * t * (3 - 2 * t);
const smooth = (a, b, x) => cubic(clamp((x - a) / (b - a)));
let seed;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const noise = new Float32Array(512 * 512);
function value(x, y) {
  const xi = floor(x),
    yi = floor(y);
  const a = xi & 511,
    b = (xi + 1) & 511,
    c = (yi & 511) << 9,
    d = ((yi + 1) & 511) << 9;
  const u = cubic(x - xi),
    v = cubic(y - yi);
  return mix(mix(noise[c + a], noise[c + b], u), mix(noise[d + a], noise[d + b], u), v);
}
function fbm(x, y, octaves, ratio = 0.51) {
  let s = 0,
    w = 1;
  for (let i = 0; i < octaves; i++) {
    s += w * value(x, y);
    const prev = x;
    x = 1.6 * x + 1.24 * y + 75;
    y = -1.24 * prev + 1.6 * y + 21;
    w *= ratio;
  }
  return s;
}
function guide(pts) {
  let i = 2;
  return Array.from({ length: W }, (_, x) => {
    while (x > pts[i]) i += 2;
    return mix(pts[i - 1], pts[i + 1], (x - pts[i - 2]) / (pts[i] - pts[i - 2]));
  });
}
async function fromSvg(body) {
  const s =
    '<svg xmlns="http://www.w3.org/2000/svg" width="3600" height="800" viewBox="0 0 1800 400">' +
    body +
    "</svg>";
  return sharp(Buffer.from(s), { unlimited: true }).resize(W, H).ensureAlpha().raw().toBuffer();
}
async function ink() {
  // Terrain is drawn from back to front. The light on each fold is evaluated
  // on the projected surface and engraved as hatches following the fall line.
  const density = new Float32Array(W * H);
  const slopes = [
    [
      0, 122, 208, 92, 367, 138, 471, 103, 576, 153, 673, 130, 828, 186, 943, 155, 1002, 174, 1138, 102, 1201,
      119, 1320, 64, 1430, 136, 1577, 92, 1649, 142, 1800, 108,
    ],
    [
      0, 132, 180, 158, 360, 87, 438, 123, 527, 159, 621, 148, 745, 203, 864, 178, 957, 203, 1080, 152, 1151,
      126, 1260, 168, 1390, 132, 1493, 149, 1622, 123, 1800, 137,
    ],
    [
      0, 78, 89, 113, 190, 92, 297, 183, 402, 139, 513, 198, 626, 202, 821, 240, 933, 212, 1053, 204, 1200,
      152, 1290, 156, 1397, 81, 1510, 147, 1664, 117, 1800, 41,
    ],
    [
      0, 101, 106, 108, 222, 193, 338, 210, 436, 230, 581, 273, 710, 256, 806, 269, 937, 239, 1023, 242, 1132,
      219, 1293, 206, 1421, 140, 1511, 179, 1640, 139, 1810, 84,
    ],
    [
      0, 153, 114, 186, 240, 244, 317, 239, 420, 286, 523, 291, 659, 332, 774, 307, 903, 304, 1086, 265, 1180,
      234, 1409, 278, 1547, 223, 1715, 193, 1800, 175,
    ],
    [
      0, 219, 173, 239, 232, 285, 354, 295, 457, 352, 598, 373, 741, 385, 881, 354, 1048, 317, 1147, 322,
      1254, 283, 1339, 282, 1493, 247, 1652, 197, 1800, 198,
    ],
    [
      0, 265, 128, 297, 302, 323, 405, 385, 571, 410, 764, 465, 973, 410, 1100, 387, 1237, 357, 1317, 305,
      1475, 310, 1591, 262, 1771, 217, 1800, 228,
    ],
  ];
  for (let l = 0; l < slopes.length; l++) {
    const line = guide(slopes[l]),
      id = 12.4 * l;
    const summit = new Float32Array(W);
    const depth = [0.2, 0.35, 0.64, 0.76, 0.82, 0.95, 1][l];
    const haze = [0.9, 0.96, 0.93, 0.95, 0.97, 0.85, 0.1][l];
    for (let x = 0; x < W; x++) {
      const radius = l < 4 ? 10 : 5;
      summit[x] = line[x] + radius * fbm(x * 0.014, id, 7, 0.66);
    }
    const a = Float32Array.from(summit);
    for (let z = 0; z < 230; z++) {
      let left = 0;
      for (let x = 0; x < W; x++) {
        const f = x + z * 0.91 * (x < 776 ? -1 : 1) + 8 * value(x * 0.014 + id, z * 0.03);
        const t = x + 20 * value(x * 0.003 + id, z * 0.007);
        const side = 36 * fbm(t * 0.015 + id, z * 0.009, 6, 0.53) + 14 * fbm(f * 0.038, z * 0.013 + id, 4);
        const h = mix(summit[x], line[x] + side, 1 - exp(-z * 0.033)) + z * 0.93;
        const dy = h - a[x],
          dx = h - left;
        left = h;
        // Surface roughness breaks up the slopes, especially near the skyline.
        const shadow = clamp(
          0.65 + 0.26 * dx * (x < 780 ? -1 : 1) + 0.1 * dy + 0.08 * value(f * 0.13, z * 0.06),
        );
        const start = floor(a[x]),
          end = floor(h);
        a[x] = h;
        for (let y = max(0, start); y <= min(H - 1, end); y++) {
          const stripe = sin(f * 3.1 + y * 0.26 + 3 * value(t * 0.09, y * 0.05));
          const dither = rand() + rand() - 1;
          const q = smooth(0.04, 1.08, shadow + 0.22 * dither);
          const wash = 1 - haze * smooth(0, 62 + 5 * l, z + 12 * value(x * 0.008, y * 0.025));
          const fader = 1 - 0.92 * smooth(50, 173, z);
          const tone = depth * (0.09 + 0.4 * q + 0.42 * (stripe < 2 * q - 1)) * wash * fader;
          density[y * W + x] = tone;
        }
      }
    }
  }
  // Pines as broken pen strokes, progressively darker and taller toward the viewer.
  let trees = "";
  for (const [j, poly, count, amplitude] of [
    [
      0,
      [
        0, 218, 156, 250, 316, 287, 535, 337, 748, 366, 905, 338, 1104, 307, 1260, 277, 1391, 295, 1531, 259,
        1738, 195, 1800, 205,
      ],
      1200,
      20,
    ],
    [
      1,
      [
        0, 229, 133, 287, 300, 314, 478, 369, 600, 389, 819, 381, 1090, 363, 1180, 313, 1292, 302, 1488, 324,
        1643, 261, 1750, 217, 1800, 249,
      ],
      840,
      42,
    ],
    [
      2,
      [0, 313, 127, 339, 333, 394, 619, 413, 990, 441, 1147, 397, 1296, 372, 1444, 329, 1595, 304, 1800, 242],
      500,
      84,
    ],
  ]) {
    const base = guide(poly).map((y, x) => y + fbm(x * 0.022, j * 13, 5) * 11);
    const fill = ["#797976", "#393938", "#181818"][j];
    trees +=
      '<g fill="' +
      fill +
      '"><path d="M0 450L' +
      base.map((y, x) => x + " " + floor(y)).join("L") +
      'V450Z"/>';
    for (let k = 0; k < count; k++) {
      const x = floor(rand() * W),
        y = base[x] + rand() * 15;
      const h = amplitude * (0.3 + rand() ** 3) * (0.9 + 0.28 * value(x * 0.04, j));
      let d = "M0 0";
      for (const s of [-1, 1]) {
        d += "M0 0";
        for (let b = 1; b <= 16; b++) {
          const w = (0.02 + b * 0.007) * (0.6 + rand() * 0.65) * s,
            u = b * 0.058;
          d +=
            "L" +
            (w * 0.22).toFixed(3) +
            " " +
            (u - 0.052).toFixed(3) +
            "L" +
            w.toFixed(3) +
            " " +
            (u + rand() * 0.046).toFixed(3) +
            "L0 " +
            (u - 0.02).toFixed(3);
        }
        d += "L0 1Z";
      }
      trees +=
        '<path d="' +
        d +
        '" transform="translate(' +
        x +
        " " +
        (y - h) +
        ") scale(" +
        h +
        ')" stroke="' +
        fill +
        '" stroke-width=".017" stroke-linejoin="round"/>';
    }
    trees += "</g>";
  }
  const front = await fromSvg(trees);
  const rgb = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const idx = y * W + x,
        texture = rand() + rand() - 1,
        ink = density[idx];
      const cloud = fbm(x * 0.002, y * 0.022, 4);
      let pigment = clamp(ink + cloud * 0.019);
      const trees = front[idx * 4 + 3] / 255;
      const fog =
        smooth(0.2, 0.82, value(x * 0.0025, y * 0.037) + 0.15 * cloud) * 0.12 +
        (1 - trees) * smooth(-0.1, 0.69, cloud) * 0.46 * smooth(95, 203, y);
      pigment = mix(pigment, 1 - front[idx * 4] / 255, trees);
      pigment *= 1 - fog;
      // Riso dot gain and light tooth in the warm stock.
      const screen = sin(2.07 * x + 0.88 * y) * sin(2.07 * y - 0.88 * x);
      const amount = 0.43 * (1 - abs(2 * pigment - 1));
      pigment = clamp(pigment + amount * (screen + texture * 0.72));
      const sun = smooth(61, 59, hypot(x - 806, y - 91));
      const paper = texture * 17 + 2.6 * cloud + 3 * value(x * 0.068, y * 0.08);
      for (let c = 0; c < 3; c++) {
        const luma = mix([247, 245, 237][c], [10, 12, 16][c], pigment);
        rgb[3 * idx + c] = clamp(mix(luma, [239, 65, 23][c], sun) + paper, 0, 255);
      }
    }
  return rgb;
}

for (const [name, draw] of Object.entries({ ink, chrome, paper })) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  seed = 4375;
  for (let i = 0; i < noise.length; i++) noise[i] = rand() * 2 - 1;
  const data = await draw();
  const file = fileURLToPath(new URL("../assets/cover-" + name + ".webp", import.meta.url));
  await sharp(data, { raw: { width: W, height: H, channels: 3 } })
    .webp({ quality: name === "ink" ? 89 : 86, smartSubsample: true })
    .toFile(file);
}

async function paper() {
  const bone = "#f4f0e2",
    blue = "#2147d4",
    green = "#729479",
    black = "#191b1a",
    yellow = "#ffc718";
  const lines = Array.from(
    { length: 13 },
    (_, i) =>
      '<circle cx="1307" cy="298" r="' +
      (66 + 23 * i) +
      '" fill="none" stroke="' +
      black +
      '" stroke-width="11.5"/>',
  ).join("");
  const wedges = Array.from(
    { length: 22 },
    (_, i) =>
      '<path d="M0 0L-35 -445 L35 -445Z" fill="' + bone + '" transform="rotate(' + (i * 360) / 22 + ')"/>',
  ).join("");
  const blocks = Array.from(
    { length: 96 },
    (_, i) =>
      '<rect x="' +
      (i % 8) * 65 +
      '" y="' +
      floor(i / 8) * 65 +
      '" width="65" height="65" fill="' +
      ((floor(i / 8) + i) % 2 === 0 ? bone : blue) +
      '"/>',
  ).join("");
  const p = await fromSvg(`
   <rect width="1800" height="400" fill="${bone}"/>
   <circle cx="28" cy="8" r="329" fill="${black}"/>
   <circle cx="293" cy="450" r="346" fill="${blue}"/>
   <path fill="${green}" d="M-50 26L525 470H-50Z"/>
   <path fill="${black}" d="M371 0L448 0L574 78L497 78Z M371 105L448 105L574 183L497 183Z M371 210L448 210L574 288L497 288Z"/>
   <path fill="${blue}" d="M417 460L728 47V460Z"/>
   <circle cx="875" cy="170" r="205" fill="${yellow}"/>
   ${lines}
   <path fill="${green}" d="M794 400A339 339 0 0 1 1133 61V400Z"/>
   <path fill="${black}" d="M667 437L1114 231L1114 437Z"/>
   <path fill="${bone}" d="M1262 437L1348 44L1696 431Z"/>
   <path fill="${blue}" d="M1270 437L1356 87L1697 437Z"/>
   <g transform="translate(1600 -195) rotate(13)">${blocks}</g>
   <path fill="${black}" d="M1410 470A428 428 0 0 1 1838 42V470Z"/>
   <circle cx="1626" cy="360" r="111" fill="${yellow}"/>
   <circle cx="254" cy="294" r="102" fill="${bone}"/>
   <clipPath id="fan"><circle cx="254" cy="294" r="102"/></clipPath>
   <g clip-path="url(#fan)"><circle cx="254" cy="294" r="102" fill="${black}"/>
      <g transform="translate(254 294)">${wedges}</g>
   </g>`);
  const data = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // Slightly ragged screen-print edges, with darker grain where ink is heavy.
      const u = floor(clamp(x + 0.5 + 1.5 * value(x * 0.12, y * 0.12), 0, W - 1));
      const v = floor(clamp(y + 0.5 + 1.5 * value(y * 0.14, x * 0.14), 0, H - 1));
      const i = 4 * (u + W * v),
        b = 3 * (x + W * y);
      const noise =
        (rand() + rand() - 1) * 39 + fbm(x * 0.23, y * 0.23, 4) * 10 + 3 * value(x * 0.022, y * 0.012);
      const spec = rand() > 0.988 ? 45 * rand() : 0;
      const gain = p[i + 2] > 210 && p[i] > 200 ? 0.42 : 1;
      for (let c = 0; c < 3; c++) data[b + c] = clamp(p[i + c] + noise * gain + spec, 0, 255);
    }
  return data;
}
async function chrome() {
  // Mesh a twisting, flattened tube along a 3D spline. The last three
  // entries at each control point are width, thickness, and roll in radians.
  const path = [
    [-440, 390, -120, 146, 69, 0.15],
    [-240, 180, -110, 178, 78, 0.17],
    [45, -9, -20, 145, 98, 0.53],
    [254, 276, 40, 148, 91, 1.21],
    [370, 701, 152, 145, 84, 2.23],
    [614, 273, 241, 163, 87, 3.6],
    [847, -15, 221, 136, 68, 4.24],
    [1140, 57, 132, 126, 93, 5.04],
    [1280, 395, -57, 129, 86, 6.11],
    [925, 558, -225, 115, 75, 7.27],
    [668, 209, -324, 143, 70, 7.62],
    [865, -72, -374, 145, 65, 8.35],
    [1330, -360, -175, 163, 98, 8.87],
    [1705, 73, 114, 142, 85, 9.63],
    [1338, 233, 260, 147, 77, 10.54],
    [1410, 611, 211, 154, 88, 11.86],
    [1710, 341, 10, 146, 108, 12.74],
    [1971, 61, 92, 181, 54, 14.06],
    [2250, 185, 69, 178, 84, 15.92],
    [2562, 494, 0, 186, 67, 16.75],
  ];
  const factor = 2,
    w = factor * W,
    h = factor * H;
  const depth = new Float32Array(w * h).fill(-10000);
  const xBuf = new Float32Array(w * h),
    yBuf = new Float32Array(w * h),
    zBuf = new Float32Array(w * h);
  const unit = ([a, b, c]) => {
    const len = hypot(a, b, c);
    return [a / len, b / len, c / len];
  };
  const difference = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
  const spline = (t) => {
    const i = clamp(floor(t), 1, path.length - 3),
      u = t - i;
    return path[i].map((b, j) => {
      const a = path[i - 1][j],
        c = path[i + 1][j],
        d = path[i + 2][j];
      return (a + 4 * b + c + u * (3 * (c - a) + u * (3 * (a - 2 * b + c) + u * (3 * (b - c) + d - a)))) / 6;
    });
  };
  const slices = 160,
    samples = 60;
  function section(q) {
    const t = q / samples + 1;
    const [x, y, z, r, s, roll] = spline(t);
    const dir = unit(difference(spline(t + 0.001), spline(t - 0.001)));
    const e1 = unit([-dir[1], dir[0], 0]),
      e2 = cross(dir, e1);
    const points = [];
    for (let i = 0; i < slices; i++) {
      const a = (2 * PI * i) / slices;
      const cr = cos(roll),
        sr = sin(roll);
      const u = r * cos(a) * (1 + 0.045 * cos(3 * a + t));
      const v = s * sin(a) + s * 0.17 * sin(3 * a + t * 0.64) + s * 0.06 * sin(2 * a + t * 2.1);
      const q = cr * u - sr * v,
        p = sr * u + cr * v;
      points.push([
        (x + q * e1[0] + p * e2[0]) * factor,
        (y + q * e1[1] + p * e2[1]) * factor,
        (z + q * e1[2] + p * e2[2]) * factor,
      ]);
    }
    return points;
  }
  function triangle(a, b, c) {
    const loX = max(0, Math.ceil(min(a[0], b[0], c[0]))),
      hiX = min(w - 1, floor(max(a[0], b[0], c[0])));
    const loY = max(0, Math.ceil(min(a[1], b[1], c[1]))),
      hiY = min(h - 1, floor(max(a[1], b[1], c[1])));
    if (hiX < loX || hiY < loY) return;
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      ex = c[0] - a[0],
      ey = c[1] - a[1];
    const inverse = 1 / (dx * ey - dy * ex);
    if (!Number.isFinite(inverse)) return;
    for (let y = loY; y <= hiY; y++)
      for (let x = loX; x <= hiX; x++) {
        const u = ((x - a[0]) * ey - (y - a[1]) * ex) * inverse;
        const v = ((y - a[1]) * dx - (x - a[0]) * dy) * inverse;
        const r = 1 - u - v;
        if (u < 0 || v < 0 || r < 0) continue;
        const z = a[2] * r + b[2] * u + c[2] * v;
        const k = x + y * w;
        if (depth[k] > z) continue;
        depth[k] = z;
        xBuf[k] = a[3] * r + b[3] * u + c[3] * v;
        yBuf[k] = a[4] * r + b[4] * u + c[4] * v;
        zBuf[k] = a[5] * r + b[5] * u + c[5] * v;
      }
  }
  let prev = section(-1),
    current = section(0);
  for (let n = 0; n <= (path.length - 3) * samples; n++) {
    const next = section(n + 1);
    for (let i = 0; i < slices; i++) {
      const dx = difference(next[i], prev[i]);
      const dy = difference(current[(i + 1) % slices], current[(i + slices - 1) % slices]);
      current[i].push(...unit(cross(dx, dy)));
    }
    if (n > 0)
      for (let i = 0; i < slices; i++) {
        const j = (i + 1) % slices;
        triangle(prev[i], current[i], current[j]);
        triangle(prev[i], current[j], prev[j]);
      }
    prev = current;
    current = next;
  }
  const rgb = Buffer.alloc(w * h * 3);
  const gauss = (x) => exp(-x * x);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = x + y * w,
        depthHere = depth[k];
      if (depthHere === -10000) {
        const glow = gauss((x / w - 0.4) * 4) * gauss((y / h - 0.6) * 2.5);
        rgb[3 * k] = 6 + glow * 9;
        rgb[3 * k + 1] = 6 + glow * 9;
        rgb[3 * k + 2] = 12 + glow * 36;
        continue;
      }
      const nx = xBuf[k],
        ny = yBuf[k],
        nz = zBuf[k];
      const t = (2 * nz) / (nx * nx + ny * ny + nz * nz);
      const u = nx * t,
        v = ny * t,
        f = nz * t - 1;
      const lat = v + 0.18 * sin(2 * u + f) - 0.15 * u - 0.09 * f;
      // Reflect a studio of curved light banks in dark polished metal.
      const softTop = 143 * gauss((lat + 0.52) / 0.325);
      const silver = 200 * gauss((lat + 0.28) / 0.087) + 174 * gauss((lat + 0.1) / 0.022);
      const violet = 117 * gauss((lat - 0.24) / 0.185) * (1 - f * 0.62);
      const cyan = 147 * gauss((lat - 0.48) / 0.12) * (1 + f * 0.42);
      const ribbon = 215 * gauss((lat - 0.66) / 0.027);
      const spark = 154 * gauss((lat - 0.96) / 0.081);
      const deep = 102 * gauss((lat + 1) / 0.154);
      const sparkle = 153 * gauss((u - 0.38 * f + 0.37 * v - 0.6) / 0.033);
      const fade = 1 - 0.9 * gauss((u + 0.42 * f - 0.18 * v - 0.44) / 0.28);
      let r =
        8 +
        softTop * 0.86 +
        silver * 0.99 +
        violet * 0.78 +
        cyan * 0.16 +
        ribbon * 0.59 +
        spark * 0.8 +
        deep * 0.26;
      let g =
        9 +
        softTop * 0.91 +
        silver +
        violet * 0.61 +
        cyan * 0.52 +
        ribbon * 0.82 +
        spark * 0.58 +
        deep * 0.32;
      let b = 17 + softTop + silver + violet * 1.34 + cyan * 1.23 + ribbon + spark * 1.23 + deep * 1.42;
      const rim = gauss(nz / 0.16),
        glow = sparkle + rim * 65;
      const lighting = fade * (0.75 + 0.25 * smooth(-350, 60, depthHere / factor));
      rgb[3 * k] = clamp(r * lighting + glow * 0.76, 0, 255);
      rgb[3 * k + 1] = clamp(g * lighting + glow * 0.83, 0, 255);
      rgb[3 * k + 2] = clamp(b * lighting + glow, 0, 255);
    }
  return sharp(rgb, { raw: { width: w, height: h, channels: 3 } })
    .resize(W, H)
    .raw()
    .toBuffer();
}
