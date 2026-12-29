/**
 * A contact-print study for the herbarium. Builds a pressed frond from a
 * curved rachis, alternating pinnae and serrate pinnules. The second pass
 * simulates paper grain, uneven exposure and a soft, contact-printed edge.
 */
import sharp from "sharp";
import { fileURLToPath } from "node:url";
const { min, max, sin, cos, floor, pow, hypot, PI } = Math;
const width = 1100,
  height = 684,
  scale = 2,
  W = width * scale,
  H = height * scale;
const lerp = (a, b, t) => a + (b - a) * t;
const clip = (t) => max(0, min(1, t));
const ease = (t) => t * t * (3 - 2 * t);
const fade = (lo, hi, x) => ease(clip((x - lo) / (hi - lo)));
let seed = 142012;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const jitter = (d) => d * (rand() * 2 - 1);
const table = Float32Array.from({ length: 512 * 512 }, () => jitter(1));
function noise(x, y) {
  const u = floor(x),
    v = floor(y);
  const a = u & 511,
    b = (u + 1) & 511,
    c = (v & 511) * 512,
    d = ((v + 1) & 511) * 512;
  const p = ease(x - u),
    q = ease(y - v);
  return lerp(lerp(table[a + c], table[b + c], p), lerp(table[a + d], table[b + d], p), q);
}
function turbulence(x, y, n = 6, gain = 0.52) {
  let a = 1,
    sum = 0;
  for (let i = 0; i < n; ++i) {
    sum += a * noise(x, y);
    const prev = x;
    x = 1.69 * x + 1.4 * y + 20;
    y = -1.4 * prev + 1.69 * y + 55;
    a *= gain;
  }
  return sum;
}

const offset = ([x, y], a, d) => [x + cos(a) * d, y + sin(a) * d];
const coord = ([x, y]) => x.toFixed(2) + " " + y.toFixed(2);
const direction = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]);
let plant = "";
function polygon(shape, density) {
  plant +=
    '<path d="M' +
    shape.map(coord).join("L") +
    'Z" fill="white" fill-opacity="' +
    clip(density).toFixed(3) +
    '"/>';
}
function filament(points, size, amount = 1) {
  plant +=
    '<path d="M' +
    points.map(coord).join("L") +
    '" fill="none" stroke="white" stroke-width="' +
    size.toFixed(2) +
    '" stroke-linecap="round" stroke-linejoin="round" opacity="' +
    amount.toFixed(3) +
    '"/>';
}
function stem(t) {
  return [
    1018 - 653 * t + 435 * t * t + 100 * t * t * t + 5 * sin(9 * t + 2),
    711 - 679 * t + 4 * sin(11 * t),
  ];
}
function tapered(track, n, start, tip, transmission = 1) {
  const right = [],
    left = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      pos = track(t),
      a = direction(track(t - 0.002), track(t + 0.002));
    const r = lerp(start, tip, t) * (1 + jitter(0.02));
    right.push(offset(pos, a + PI / 2, r));
    left.unshift(offset(pos, a - PI / 2, r));
  }
  polygon(right.concat(left), transmission);
}
function pinnule(base, angle, len, radius, bend) {
  const n = 3 + floor(len * 0.2);
  const pos = (t) => offset(offset(base, angle, len * t), angle + PI / 2, len * bend * t * t);
  const half = (side) => {
    const pts = [];
    const shape = (u, f) => {
      const w = radius * (0.18 + 1.14 * sin(PI * pow(u, 0.68)) ** 0.46) * (1 - 0.29 * u);
      return offset(pos(u), angle + (side * PI) / 2, w * f);
    };
    pts.push(shape(0, 0.34));
    for (let b = 0; b < n; b++) {
      const left = b / n,
        right = (b + 1) / n;
      const weight = 1 + jitter(0.16);
      pts.push(
        shape(lerp(left, right, 0.32), weight * 0.93),
        shape(lerp(left, right, 0.77), weight * 1.03),
        shape(lerp(left, right, 0.98), 0.5 + jitter(0.17)),
      );
    }
    pts.push(pos(1 + jitter(0.04)));
    return pts;
  };
  polygon(half(-1).concat(half(1).reverse()), 0.79 + jitter(0.19));
  const midpoints = [pos(0.04), pos(0.35), pos(0.59), pos(0.92)];
  filament(midpoints, max(0.18, radius * 0.14), 0.92);
  if (len > 9) {
    for (let j = 1; j < n; j++) {
      const t = (j - 0.14) / n;
      for (const s of [-1, 1]) {
        const end = offset(pos(t + 0.52 / n), angle + (s * PI) / 2, radius * 0.82);
        filament([pos(t - 0.25 / n), end], 0.19, 0.53);
      }
    }
  }
}
function pinna(t, side, lobes) {
  const origin = stem(t),
    a = direction(stem(t - 0.005), stem(t + 0.005));
  const envelope = (0.8 + 0.28 * sin(PI * t * 1.26)) * pow(1 - t, 0.56);
  const len = 265 * envelope * (1 + jitter(0.055)) * (side > 0 ? 1.03 : 1);
  const spread = (side === 1 ? -0.29 - t * 0.5 - a : -1.55 + t * 0.63) + jitter(0.062);
  const twist = side * (0.325 + jitter(0.21));
  const wave = 0.009 + jitter(0.012);
  const axis = (u) => {
    const point = offset(origin, a + spread, len * u);
    const sag = twist * u * (1 - u) + wave * sin(7 * u);
    return offset(point, a + spread + PI / 2, len * sag);
  };
  tapered(axis, 32, 1.3 * (1 - t * 0.71), 0.12, 0.94);
  const n = max(3, floor(len / 11.9) + 1);
  const sw = len / n;

  for (const s of [-1, 1]) {
    for (let j = 0; j < n; j++) {
      const u = (j + 0.75 + (s === -1 ? 0.45 : 0) + jitter(0.1)) / (n + 0.57);
      if (u > 1) continue;
      const base = axis(u),
        tangent = direction(axis(u - 0.002), axis(u + 0.002));
      const d = (1.34 + 0.42 * sin(PI * u) - 0.8 * u) * (0.61 + 0.39 * fade(0, 0.15, u));
      const size = lobes * d * (1 + jitter(0.13)) * (s < 0 ? 0.93 : 1);
      const angle = tangent + s * (1.15 - 0.54 * u + jitter(0.115));
      pinnule(base, angle, size, sw * 0.41 * (1 - 0.43 * u), -s * (0.12 + jitter(0.15)));
    }
  }
  const tip = axis(0.915);
  pinnule(tip, direction(tip, axis(1)), max(lobes * 0.57, len * 0.13), sw * 0.29, jitter(0.16));
}
function frond() {
  const qs = [
    0.11, 0.196, 0.275, 0.349, 0.419, 0.483, 0.545, 0.604, 0.657, 0.706, 0.751, 0.793, 0.831, 0.866, 0.895,
    0.922, 0.944, 0.961, 0.974, 0.984,
  ];
  for (let i = 0; i < qs.length; i++) {
    const t = qs[i],
      space = (qs[i + 1] ?? 0.994) - t;
    const lobes = space * 680 * 0.44;
    pinna(t, -1, lobes);
    pinna(t + space * (0.38 + jitter(0.2)), 1, lobes);
  }
  tapered(stem, 160, 4, 0.27);
  for (const j of [1, 2, 3]) {
    filament(
      Array.from({ length: 52 }, (_, i) => offset(stem(i / 52), 0.15, (j - 2) * (1 - i / 52))),
      0.53,
      0.5,
    );
  }
}
frond();
const full =
  '<svg xmlns="http://www.w3.org/2000/svg" width="' +
  W +
  '" height="' +
  H +
  '" viewBox="0 0 1100 684"><rect width="1100" height="684" fill="black"/>' +
  plant +
  "</svg>";
const mask = await sharp(Buffer.from(full), { unlimited: true }).removeAlpha().greyscale().raw().toBuffer();
const out = Buffer.alloc(W * H * 3);
const blur = (s) =>
  sharp(mask, { raw: { width: W, height: H, channels: 1 } })
    .blur(s)
    .greyscale()
    .raw()
    .toBuffer();
const soft = await blur(1.48),
  haze = await blur(6.6);
function develop() {
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const i = px + py * W,
        x = px / scale,
        y = py / scale;
      const grain = rand() + rand() - 1;
      const stock = turbulence(x * 0.01, y * 0.01, 7, 0.62);
      const long = turbulence(x * 0.015, y * 0.0016, 5, 0.54);
      const fine = turbulence(x * 0.077, y * 0.083, 4, 0.51);
      const exposure = stock * 0.6 + long * 0.36 + fine * 0.2;
      const vignette = fade(0, 119, min(x, width - x, y, height - y));
      const fog = fade(585, 920, x);

      const edge = min(x, width - x, y, height - y);
      const spill = 1 - fade(0, 35, edge + 2 * noise(x * 0.2, y * 0.2) + 11 * stock);
      const salts = fade(
        0.76,
        1.3,
        stock * 0.47 + noise(x * 0.09, y * 0.09) * 0.37 + noise(x * 0.33, y * 0.66) * 0.12 + 0.05 * grain,
      );
      const brush = turbulence(x * 0.101, y * 0.002, 4) * 2;
      const chemistry =
        13 * exposure + 10 * vignette + 7 * fog + brush * 0.49 + spill * (16 + stock * 8) + salts * 34;
      const bloom = fade(45, 0, edge) * noise(x * 0.043, y * 0.048);
      const ledge = fade(5, 0, edge + (stock * 0.92 + fine * 0.97) * 4);
      const white = clip(
        ((0.52 * mask[i] + 0.36 * soft[i] + 0.12 * haze[i]) / 255) * (1.05 + fine * 0.12 + grain * 0.13) +
          0.19 * ledge * clip(-stock + 0.4 * grain) +
          0.074 * clip(bloom),
      );
      const base = [7 + chemistry * 0.28, 42 + chemistry, 108 + chemistry * 1.24];
      const high = [232, 238, 218];
      for (let c = 0; c < 3; c++) {
        const tone = lerp(base[c], high[c], white) + grain * 12 + fine * 3.5;
        out[3 * i + c] = max(0, min(255, tone));
      }
    }
}
develop();
for (let j = 0; j < 8400; j++) {
  const x = floor(rand() * W),
    y = floor(rand() * H);
  const radius = 0.56 + rand() ** 5 * 1.52;
  const edge = min(x, W - x, y, H - y) * 0.5;
  const strength = (1 - fade(0, 127, edge) * 0.87) * rand() * 0.65;
  for (let u = -2; u <= 2; u++)
    for (let v = -2; v <= 2; v++) {
      if (x + u < 0 || x + u >= W || y + v < 0 || y + v >= H) continue;
      const k = 3 * ((y + v) * W + x + u);
      const alpha = fade(1, 0, hypot(u, v) / radius) * strength;
      for (let i = 0; i < 3; i++) out[k + i] = lerp(out[k + i], 249, alpha);
    }
}
await sharp(out, { raw: { width: W, height: H, channels: 3 } })
  .webp({ quality: 85, smartSubsample: true })
  .toFile(fileURLToPath(new URL("../assets/fern.webp", import.meta.url)));
