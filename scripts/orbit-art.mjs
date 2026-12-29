/**
 * Deterministic planetary illustration for Orbit. Projected orbits and the
 * interactable note anchors share 1100 × 684 coordinates. Render at 2x.
 */
import sharp from "sharp";
import { fileURLToPath } from "node:url";
const { abs, sin, cos, exp, PI, floor, hypot, sqrt, min, max } = Math;
const ss = 2,
  W = 1100 * ss,
  H = 684 * ss;
const image = new Float32Array(W * H * 3);
let seed = 728082;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const grid = Float32Array.from({ length: 512 * 512 }, () => rand() * 2 - 1);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (t) => max(0, min(1, t));
const ease = (t) => t * t * (3 - 2 * t);
const ramp = (a, b, t) => ease(clamp((t - a) / (b - a)));
function noise(x, y) {
  const u = floor(x),
    v = floor(y);
  const a = u & 511,
    b = (u + 1) & 511,
    c = (v & 511) * 512,
    d = ((v + 1) & 511) * 512;
  const p = ease(x - u),
    q = ease(y - v);
  return lerp(lerp(grid[a + c], grid[b + c], p), lerp(grid[a + d], grid[b + d], p), q);
}
function clouds(x, y, n = 6, s = 0.514) {
  let a = 1,
    sum = 0;
  for (let i = 0; i < n; ++i) {
    sum += a * noise(x, y);
    const prev = x;
    x = 1.76 * x + 1.18 * y + 50;
    y = -1.18 * prev + 1.76 * y + 9;
    a *= s;
  }
  return sum;
}
const angle = (27 * PI) / 180,
  ca = cos(angle),
  sa = sin(angle);
const cx = 284,
  cy = 339;
const palette = [
  [255, 173, 104],
  [232, 218, 190],
  [124, 177, 255],
  [234, 232, 230],
  [255, 139, 92],
  [211, 178, 251],
  [105, 224, 208],
];
const anchors = [
  [cx, cy, 83],
  [142, 138, 20],
  [421, 123, 33],
  [509, 295, 15],
  [461, 457, 25],
  [231, 559, 17],
  [100, 285, 15.5],
];
function paint(x, y, w, h, fn) {
  const x1 = max(0, floor((x - w) * ss)),
    x2 = min(W, (x + w) * ss);
  const y1 = max(0, floor((y - h) * ss)),
    y2 = min(H, (y + h) * ss);
  for (let j = y1; j < y2; j++)
    for (let i = x1; i < x2; i++) {
      fn((j * W + i) * 3, i / ss - x, j / ss - y);
    }
}
function add(k, r, g, b) {
  image[k] += r;
  image[k + 1] += g;
  image[k + 2] += b;
}
function blend(k, r, g, b, opacity = 1) {
  image[k] = lerp(image[k], r, opacity);
  image[k + 1] = lerp(image[k + 1], g, opacity);
  image[k + 2] = lerp(image[k + 2], b, opacity);
}
function space() {
  paint(0, 0, 1100, 684, (k, x, y) => {
    const dx = x - cx,
      dy = y - cy;
    const r = hypot(dx, dy),
      left = 1 - ramp(420, 698, x);
    const t = x * 0.005,
      v = y * 0.005;
    const a = clouds(t + 1, v, 6),
      b = clouds(t * 2 + 4, v - 1, 5);
    const dist = y + 1.07 * x - 689 + 76 * a + 18 * b;
    const light = exp((-dist * dist) / 18000) * left;
    const p = clouds(2 * t + b * 0.35, 2 * v + a * 0.55, 7, 0.62);
    const cloud = light * clamp(0.24 + 0.27 * p + 0.15 * a) ** 1.4;
    const haze = exp((-r * r) / 165000) * left;
    const dust = (rand() + rand() - 1) * (2.5 + 3 * haze);
    const pale = exp(-((y - 0.7 * x - 476) ** 2) / 24500) * left;
    add(
      k,
      8 + 7 * haze + cloud * 46 + pale * 6 + dust,
      12 + 11 * haze + cloud * 66 + pale * 5 + dust,
      26 + 25 * haze + cloud * 124 + pale * 7 + dust,
    );
    // Inclined orbital planes. Variation in reflected light avoids a flat grid.
    const u = dx * ca - dy * sa,
      m = (dx * sa + dy * ca) / 0.68;
    const radius = hypot(u, m);
    const d = min(
      abs(radius - 210),
      abs(radius - 239),
      abs(radius - 292),
      abs(radius - 360),
      abs(radius - 460),
    );
    if (d < 1.6) {
      const orbit =
        exp((-d * d) / 0.41) *
        ramp(654, 464, x) *
        (0.76 + 0.18 * sin(radius * 0.33 + y * 0.011)) *
        (radius > 420 ? 0.45 : 1);
      add(k, 77 * orbit, 87 * orbit, 101 * orbit);
    }
  });
  const star = (x, y, r, p, spike) => {
    const size = r * (spike ? 21 : 4);
    paint(x, y, size, size, (k, a, b) => {
      const u = a / r,
        v = b / r,
        d2 = u * u + v * v;
      const intensity =
        exp(-d2 * 0.9) +
        0.09 * exp(-d2 * 0.09) +
        (spike ? 0.054 * exp(-d2 * 0.006) + 0.34 * exp(-abs(u * v) * 2 - sqrt(d2) * 0.14) : 0);
      add(k, p[0] * intensity, p[1] * intensity, p[2] * intensity);
    });
  };
  for (let i = 0; i < 4700; i++) {
    const x = rand() * 1100,
      y = rand() * 684;
    const h = rand() ** 3;
    const q = (0.18 + 0.79 * rand()) * ramp(817, 428, x);
    if (!q) continue;
    const tone = rand() < 0.22 ? [245, 224, 192] : rand() < 0.27 ? [168, 190, 255] : [226, 232, 255];
    star(
      x,
      y,
      0.19 + h * 0.54,
      tone.map((n) => n * q),
      false,
    );
  }
  for (const [x, y, a] of [
    [45, 201, 0.95],
    [289, 88, 0.87],
    [516, 165, 0.85],
    [88, 538, 1.33],
    [368, 562, 0.72],
    [334, 244, 1.06],
    [569, 402, 0.85],
    [433, 366, 0.65],
    [268, 616, 0.85],
    [128, 272, 0.92],
    [24, 396, 0.58],
    [499, 608, 0.91],
  ]) {
    star(x, y, a, [222, 235, 255], true);
  }
}
const tilt = 0.274,
  inner = 1.21,
  outer = 2.055;
const norm = sqrt(1 - tilt * tilt);
const sun = [-0.59, -0.76, 0.279];
const dotLight = tilt * sun[2] - norm * sun[1];
function planet([x, y, r], id) {
  const [cr, cg, cb] = palette[id];
  const a = id === 0 ? angle : [0.31, 0.13, -0.41, 0.2, -0.55, 0.18, 0.3][id];
  const c = cos(a),
    s = sin(a);
  const maxD = (id === 0 ? 2.45 : 2.1) * r;
  paint(x, y, maxD, maxD, (k, dx, dy) => {
    const u = (dx * c - dy * s) / r,
      v = (dx * s + dy * c) / r;
    const q = u * u + v * v,
      radius = sqrt(q);
    const d = radius - 1,
      glint = clamp(0.35 - 0.6 * u - 0.55 * v);
    if (d >= 0) {
      const halo = glint * glint * (0.42 * exp(-d * 44) + 0.12 * exp(-d * 9) + 0.04 * exp(-d * 3));
      add(k, halo * cr, halo * cg, halo * cb);
    }
    const below = sqrt(max(0, 1 - q));
    if (id === 0) {
      // Intersect the line of sight with the ring plane.
      const ry = v / tilt,
        rz = ry * norm,
        rr = hypot(u, ry);
      if (rr > inner && rr < outer && rz >= below - (d > 0 ? 9 : 0)) {
        const bands = 0.65 + 0.35 * sin(rr * 257) + 0.11 * sin(rr * 529);
        const grain = 0.66 + 0.22 * rand() + 0.17 * noise(rr * 33, 3);
        const wide = 0.21 + 0.66 * ramp(1.23, 1.49, rr) - 0.21 * ramp(1.77, 1.84, rr);
        const gap =
          (1 - ramp(1.814, 1.819, rr) * ramp(1.87, 1.85, rr)) *
          (1 - ramp(1.988, 1.992, rr) * ramp(2.013, 2.01, rr));
        const op = clamp(
          (wide + 0.17 * bands) *
            grain *
            gap *
            ramp(inner, inner + 0.06, rr) *
            ramp(outer, outer - 0.023, rr),
        );
        const proj = u * sun[0] + v * sun[1] + rz * sun[2];
        const clearance = rr * rr - proj * proj;
        const shadow = proj < 0 ? ramp(0.83, 1.17, clearance) : 1;
        const hot = 1 - ramp(1.825, 1.895, rr);
        const gold = 1 - ramp(1.23, 1.59, rr);
        const shine = 0.88 + 0.16 * bands + 0.12 * hot;
        const lit = shadow * shine;
        blend(
          k,
          41 + lit * (214 + gold * 39),
          39 + lit * (187 - gold * 17),
          49 + lit * (128 - gold * 44),
          op,
        );
        return;
      }
    }
    if (d >= 0) return;
    const z = below,
      lat = v * norm - z * tilt,
      lng = Math.atan2(u, v * tilt + z * norm);
    const n = clouds(lng * 1.35 + id * 8, lat * 5.2, 6, 0.58);
    const warp = lat + 0.028 * n + 0.007 * clouds(u * 12, lat * 21, 4, 0.63);
    const st = clouds(lng * 1.25, warp * 32 + 58 * id, 6, 0.58);
    const cloud = clouds(u * 3.1 + id + z, lat * 3 + id, 7, 0.56);
    const f = clamp(0.53 + 0.33 * st + 0.22 * noise(warp * 10 + id, 0.12) + 0.07 * cloud);
    let red, green, blue;
    if (id === 0) {
      const hot = clamp(0.43 + 0.34 * sin(warp * 22 + 0.6) + 0.24 * noise(warp * 29, 1) + 0.26 * st);
      red = 228 + 29 * f + 10 * hot;
      green = 127 + 83 * hot + 44 * f;
      blue = 73 + 84 * hot + 53 * f;
    } else if (id === 2 || id === 6) {
      const p = clamp(0.21 + 0.4 * cloud + 0.22 * f + 0.11 * n);
      red = cr * (0.45 + 0.53 * f) + p * 84;
      green = cg * (0.45 + 0.59 * f) + p * 47;
      blue = cb * (0.74 + 0.34 * f) + p * 101;
    } else {
      const mineral = clamp(0.79 + 0.23 * cloud + 0.13 * n);
      red = cr * mineral;
      green = cg * mineral;
      blue = cb * mineral;
    }
    let incident = sun[0] * u + sun[1] * v + sun[2] * z;
    if (id !== 0 && id !== 2 && id !== 6) incident += 0.058 * clouds(51 * lng, 68 * lat, 3);
    const lit = max(0, (incident + 0.039) / 1.039) ** 0.45;
    let transmission = 1;
    if (id === 0) {
      // Ring shadow falls across the gas giant's cloud deck.
      const t = lat / dotLight;
      const ru = u + sun[0] * t,
        rv = (v + sun[1] * t) / tilt;
      const rr = hypot(ru, rv);
      if (t > 0 && rr >= inner && rr < outer) {
        transmission = 1 - 0.48 * ramp(inner, inner + 0.34, rr) * ramp(outer, outer - 0.1, rr);
      }
    }
    const film = 1 + (rand() + rand() - 1) * 0.063;
    const illumination = film * ((0.78 + 0.23 * lit) * lit * transmission + 0.038);
    const rim = (1 - z) ** 4 * glint * 0.93;
    const ambient = 0.6 + z * 0.43;
    const bounce = 0.11 * (1 - lit) * (1 - z) ** 2;
    blend(
      k,
      red * illumination + rim * 240 + 10 * ambient + bounce * 109,
      green * illumination + rim * 227 + 12 * ambient + bounce * 128,
      blue * illumination + rim * 239 + 24 * ambient + bounce * 227,
    );
  });
}
space();
anchors.forEach(planet);
const rgb = Buffer.from(image.map((v) => max(0, min(255, v + 0.5))));
await sharp(rgb, { raw: { width: W, height: H, channels: 3 } })
  .webp({ quality: 91, smartSubsample: true })
  .toFile(fileURLToPath(new URL("../assets/orbit.webp", import.meta.url)));
