// Original landscapes. Render the intricate parts once, so the prototypes work offline.
import sharp from "sharp";
let state = 193,
  svg;
const rand = () => (state = (state * 16807) % 2147483647) / 2147483647;
const r = (a, b) => a + (b - a) * rand();
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
function path(d, fill, attr = "") {
  svg += `<path d="${d}" fill="${fill}" ${attr}/>`;
}
function oval(x, y, w, h, fill, opacity = 1) {
  svg += `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${fill}" opacity="${opacity}"/>`;
}
function rect(x, y, w, h, fill) {
  path(`M${x} ${y}h${w}v${h}h-${w}Z`, fill);
}
function begin(colors) {
  svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1024" viewBox="0 0 1200 640"><defs>
  <linearGradient id="sky" x2="0" y2="1">${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join("")}</linearGradient>
  <linearGradient id="haze" x2="0" y2="1"><stop stop-color="#fff5c3" stop-opacity="0"/><stop offset="1" stop-color="#fff4cc" stop-opacity=".48"/></linearGradient>
  </defs>`;
  rect(0, 0, 1200, 640, "url(#sky)");
}
function ridge(points, color, rough = 1) {
  const values = [];
  let i = 1,
    n = 0;
  let d = "M-1 660";
  for (let x = 0; x <= 1200; x += 2) {
    if (x > points[i][0]) i++;
    const [x0, y0] = points[i - 1],
      [x1, y1] = points[i];
    n = 0.86 * n + r(-2, 2);
    const y =
      y0 + ((y1 - y0) * (x - x0)) / (x1 - x0) + rough * (n + 2 * Math.sin(x / 8) + 3 * Math.cos(x / 27));
    values.push(y);
    d += `L${x} ${y}`;
  }
  path(d + "V660Z", color);
  return values;
}
function birds(x, y, count, color) {
  for (let i = 0; i < count; i++) {
    const s = r(0.45, 1.08);
    path(
      "M-11 -3Q-6 -5 0 0Q5 -8 12 -7Q5 -5 1 2L-1 2Q-4 -1 -11 -3",
      color,
      `transform="translate(${x + i * 23},${y + r(-24, 17)}) rotate(${r(-22, 30)}) scale(${s})"`,
    );
  }
}
function cloud(x, y, w, fill) {
  for (let j = 0; j < 20; j++) {
    const px = x + r(-w, w);
    oval(px, y + r(-15, 14), r(26, 98), r(0.5, 5), fill, 0.24);
  }
}
function pagoda(x, y, s) {
  svg += `<g transform="translate(${x},${y}) scale(${s})">`;
  const ink = "#292736",
    red = "#8f3828",
    glow = "#ffbb65";
  path("M-4 93L0 0L4 93Z", ink);
  for (let i = 0; i < 10; i++) oval(0, 30 + i * 4.7, 5 + i * 0.52, 1.65, ink);
  oval(0, 21, 3.8, 6, ink);
  oval(0, 81, 12, 10, ink);
  for (let i = 4; i >= 0; i--) {
    const a = 85 + 43 * i,
      w = 72 + i * 9;
    svg += `<g transform="translate(0 ${a})">`;
    rect(-w * 0.54, 19, w * 1.08, 46, ink);
    rect(-w * 0.55, 26, w * 0.74, 28, red);
    for (let j = -5; j <= 5; j++) {
      rect(j * w * 0.1 - 2, 23, 4, 36, ink);
      if (j < 2) rect(j * w * 0.1 + 2, 29, w * 0.071 - 3, 13, pick([glow, "#e87c3b", "#ca6037"]));
    }
    for (let j = 0; j < 3; j++) rect(-w * 0.61, 38 + j * 4, w * 1.22, 1.6, ink);
    for (let j = -7; j <= 7; j++) rect(j * w * 0.084 - 1, 36, 2, 13, ink);
    const slope = i === 0 ? 36 : 20;
    path(
      `M${-w} 10 Q${-0.45 * w} 16 0 ${-slope} Q${0.42 * w} 14 ${w} 10 Q${0.9 * w} 18 ${0.68 * w} 22L0 25L${-0.7 * w} 22Z`,
      ink,
    );
    path(`M${-w} 10 Q${-0.46 * w} 13 0 ${-slope} L${-0.27 * w} 8Q${-0.72 * w} 16 ${-w} 10Z`, "#614047");
    path(`M${-w} 8Q0 21 ${w} 8Q0 25 ${-w} 10Z`, "#de9350");
    for (const side of [-1, 1]) {
      path(`M${side * w} 12l${side * 4} -10l${-side * 11} 9`, ink);
      rect(side * w * 0.92, 14, 1.5, 9, ink);
      oval(side * w * 0.92, 23, 2, 2.4, ink);
    }
    svg += "</g>";
  }
  svg += "</g>";
}
function canopy(x, y, size, colors) {
  const bg = pick(colors);
  for (let i = 0; i < 42; i++) {
    const dx = r(-1, 1) * size,
      dy = r(-0.61, 0.61) * size * Math.sqrt(1 - (dx / size) ** 2);
    const a = size * r(0.05, 0.27);
    oval(x + dx, y + dy, a, a * r(0.65, 1.1), i > 29 ? pick(colors) : bg);
  }
  for (let i = 0; i < 40; i++) {
    const a = r(0, 6.28),
      b = size * r(0.68, 1.2);
    oval(x + Math.cos(a) * b, y + Math.sin(a) * b * 0.64, r(0.5, 2.6), r(0.6, 2.8), pick(colors));
  }
}
function grove(line, palette, size, count = 115) {
  for (let i = 0; i < count; i++) {
    const x = r(0, 1199),
      y = line[Math.floor(x / 2)] + r(0.04, 0.9) * size;
    canopy(x, y, r(0.25, 1.12) * size, palette);
  }
}
function autumn() {
  begin(["#627889", "#db8a68", "#ffbf70", "#ffe7a3", "#ed965e", "#a13e31"]);
  cloud(230, 193, 118, "#ffcf89");
  cloud(843, 170, 295, "#fdb67c");
  cloud(645, 262, 134, "#ffeab1");
  cloud(328, 285, 104, "#fff4c0");
  oval(475, 253, 85, 85, "#ffdb85", 0.2);
  oval(475, 253, 57, 57, "#fff2bd");
  ridge(
    [
      [0, 237],
      [210, 265],
      [337, 310],
      [421, 273],
      [488, 296],
      [590, 263],
      [732, 290],
      [1090, 151],
      [1200, 183],
    ],
    "#e6915e",
    0.85,
  );
  ridge(
    [
      [0, 250],
      [266, 312],
      [410, 335],
      [538, 298],
      [592, 317],
      [700, 260],
      [800, 294],
      [1045, 225],
      [1200, 201],
    ],
    "#c86e52",
    1.3,
  );
  rect(0, 240, 1200, 100, "url(#haze)");
  ridge(
    [
      [0, 252],
      [308, 326],
      [501, 365],
      [610, 348],
      [821, 305],
      [1010, 318],
      [1200, 249],
    ],
    "#ad5350",
    1,
  );
  rect(0, 284, 1200, 95, "url(#haze)");
  ridge(
    [
      [0, 296],
      [235, 348],
      [468, 384],
      [743, 360],
      [942, 337],
      [1200, 288],
    ],
    "#9c4850",
    1,
  );
  rect(0, 324, 1200, 95, "url(#haze)");
  birds(532, 217, 5, "#5b3736");
  // Sloping tiled roofs in the valley
  for (let j = 0; j < 9; j++) {
    let x = -50;
    while (x < 1200) {
      const w = r(16, 54) * (1 + j * 0.16),
        y = 367 + j * 16 + r(-8, 8) + Math.sin(x / 77) * 5;
      const tone = j < 2 ? "#a25a4a" : j < 5 ? "#804143" : "#462d3a";
      rect(x, y, w, 31, pick(["#fcb76c", "#e1975a", "#b76346"]));
      path(`M${x - 4} ${y + 4}l${w * 0.2} ${-w * 0.18}h${w * 0.65}l${w * 0.28} ${w * 0.18}Z`, tone);
      rect(x + w * 0.16, y - w * 0.18 + 3, w * 0.7, 1.5, "#ffba6f");
      for (let k = 4; k < w - 2; k += 6) rect(x + k, y + 6, 3, 7, tone);
      x += w - r(0, 5);
    }
  }
  pagoda(854, 132, 0.98);
  const gold = ["#fbb239", "#eb7730", "#d7491f", "#af2922", "#991e20"];
  const red = ["#b82817", "#df391b", "#a91f1e", "#711e28", "#f45c1c"];
  const plum = ["#822026", "#4c212c", "#2d2030", "#371d29"];
  grove(
    ridge(
      [
        [0, 330],
        [220, 394],
        [366, 432],
        [530, 490],
        [695, 424],
        [923, 403],
        [1200, 263],
      ],
      "#a72f27",
      2,
    ),
    gold,
    29,
  );
  grove(
    ridge(
      [
        [0, 338],
        [179, 430],
        [410, 525],
        [735, 444],
        [900, 433],
        [1200, 317],
      ],
      "#542531",
      2,
    ),
    red,
    40,
  );
  grove(
    ridge(
      [
        [0, 380],
        [269, 514],
        [390, 564],
        [737, 535],
        [1200, 397],
      ],
      "#371e29",
      2,
    ),
    plum,
    50,
  );
  // A maple reaches across the view
  path(
    "M-24 510 Q90 315 62 221 Q185 203 237 147 Q290 99 364 106 Q276 88 228 131 Q215 143 185 157 L219 96L305 48L210 88 L160 162 Q114 178 63 178 Q61 109 33 49 L82 0L56 0L16 32L-5 0Z",
    "#35202a",
  );
  path("M-10 377 Q75 274 176 270L265 223L326 226L276 214L302 191L245 220L165 257L96 265L28 312Z", "#35202a");
  for (let i = 0; i < 73; i++) {
    const x = r(-10, 420),
      y = 161 - x * 0.22 + r(-79, 57);
    canopy(x, y, r(9, 53), pick([plum, red, red, gold]));
  }
  for (let i = 0; i < 32; i++) {
    const x = r(28, 298);
    canopy(x, 302 - x * 0.31 + r(-29, 8), r(13, 36), pick([plum, red, red]));
  }
  for (let i = 0; i < 43; i++) {
    const x = r(1020, 1240);
    canopy(x, 320 - (x - 1020) * 0.75 + r(-40, 33), r(18, 55), pick([plum, red, gold]));
  }
}
function lake() {
  begin(["#284461", "#6687a2", "#ffd7b1", "#abd1d5", "#477987", "#214761"]);
  oval(713, 204, 82, 82, "#fff5ce");
  ridge(
    [
      [0, 305],
      [206, 277],
      [360, 227],
      [400, 224],
      [505, 145],
      [525, 145],
      [636, 235],
      [860, 300],
      [1200, 224],
    ],
    "#8b93a5",
    0.65,
  );
  path(
    "M439 200L505 145H526L602 209L543 178L568 207L532 182L530 190L506 165L501 195L491 180L468 208L479 183Z",
    "#faebd9",
  );
  ridge(
    [
      [0, 182],
      [195, 212],
      [477, 329],
      [815, 294],
      [950, 215],
      [1080, 244],
      [1200, 190],
    ],
    "#63798c",
    1.6,
  );
  rect(0, 197, 1200, 139, "url(#haze)");
  ridge(
    [
      [0, 213],
      [286, 298],
      [487, 354],
      [826, 332],
      [1200, 232],
    ],
    "#37546d",
    1.6,
  );
  rect(0, 352, 1200, 300, "url(#sky)");
  rect(0, 352, 1200, 300, "#8eb5bb");
  for (let i = 0; i < 1600; i++) {
    const x = r(0, 1200),
      y = r(353, 650);
    oval(
      x,
      y,
      r(3, 62),
      r(0.25, 1.8),
      Math.abs(x - 713) < r(4, 126) ? "#fff1c9" : pick(["#47758c", "#c5ddda", "#759caa"]),
      r(0.1, 0.6),
    );
  }
  for (const [ox, oy, s] of [
    [901, 417, 1],
    [535, 385, 0.47],
  ]) {
    svg += `<g transform="translate(${ox} ${oy}) scale(${s})">`;
    path("M-36 0L39 0L27 8H-27Z M0 0V-101H2V0Z", "#17394b");
    path("M-3 -94L-4 -8H-32Z M5 -75L32 -8H6Z", "#fff2ce");
    svg += "</g>";
  }
  birds(340, 173, 6, "#284461");
  const ys = ridge(
    [
      [0, 321],
      [220, 378],
      [462, 531],
      [668, 656],
      [867, 614],
      [1200, 416],
    ],
    "#193e50",
    1,
  );
  for (let i = 0; i < 200; i++) {
    const x = r(0, 1200),
      h = r(18, 118),
      y = ys[Math.floor(x / 2)] + r(0, 43);
    for (let j = 1; j < 12; j++)
      path(`M${x} ${y - h + (h * j) / 14}l${-j * h * 0.016} ${h * 0.24}l${j * h * 0.032} 0Z`, "#153244");
  }
}
for (const [name, draw] of [
  ["kyoto", autumn],
  ["lake", lake],
]) {
  draw();
  const { data, info } = await sharp(Buffer.from(svg + "</svg>"), { unlimited: true })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) {
    const dx = ((i / 3) % info.width) / info.width - 0.5,
      dy = i / data.length - 0.5;
    const grain = (rand() + rand() - 1) * 21 - 26 * (dx * dx + dy * dy);
    for (let c = 0; c < 3; c++) data[i + c] = Math.max(0, Math.min(255, data[i + c] + grain));
  }
  await sharp(data, { raw: info }).resize(1560).webp({ quality: 82 }).toFile(`assets/${name}.webp`);
}
