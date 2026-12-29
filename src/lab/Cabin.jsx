import React, { useState } from "react";
import { Editor, Tools } from "./common";

// Small objects drawn directly on a 16×16 grid. The symbols double as page shortcuts.
const swatches = {
  x: "#281831",
  n: "#543461",
  w: "#fff4ce",
  s: "#f6ccb4",
  y: "#ffcb53",
  o: "#ef7b32",
  b: "#b44639",
  l: "#c8f7ff",
  a: "#72d9f7",
  i: "#4988de",
  v: "#9262cf",
  p: "#eaa2ff",
  r: "#f35e5b",
  d: "#8b293f",
  c: "#589a88",
  t: "#a9e3ac",
  k: "#6475a4",
  g: "#afaed5",
  f: "#f9edab",
};
const items = [
  // Hurricane lamp
  [
    "......xxx",
    ".....xyyyx",
    ".....x...x",
    "....xxoooxx",
    "...xsyyyyoox",
    "..xonnnnnnnox",
    "..xonywwwynox",
    "..xonywwwynox",
    "..xonoyyyonox",
    "..xonoywybnox",
    "..xonbyyybnox",
    "...xonnnnnox",
    "...xyyyyyyox",
    "..xyyooooooox",
    "..xxxxxxxxxxx",
  ],
  // Field recorder
  [
    "..xxxxxxxxxxxx",
    ".xggggggggggggx",
    ".xkttttttttttkx",
    ".xkcxxxxxxxc.kx",
    ".xkkbbyyyyyyokx",
    ".xkxxxxxxxxxxkx",
    ".xkxwlxxxxlwxkx",
    ".xkxlixxxxilxkx",
    ".xkxxxxxxxxxxkx",
    ".xkkrroooooookx",
    ".xggggggggggggx",
    ".xknxxxxxxxxnkx",
    "..xxxxxxxxxxxx",
  ],
  // Snow crystal
  [
    ".......l",
    "....l..w..l",
    ".....lawal",
    "..l...awa...l",
    "..al...w...la",
    "llaala.w.alaall",
    "...alalwaala",
    ".....alwla",
    "...alalwaala",
    "llaala.w.alaall",
    "..al...w...la",
    "..l...awa...l",
    ".....lawal",
    "....l..w..l",
    ".......l",
  ],
  // Field map
  [
    "......xx.....xx",
    "....xxwsx..xxwx",
    "..xxwwwssxxwwwx",
    ".xswttwssywtwwx",
    ".xwwtcwsswwtcwx",
    ".xwwwwwwswwwwwx",
    ".xwbbwwsywwbbwx",
    ".xwwwbbwsybwwwx",
    ".xwwwwsbbwwttwx",
    ".xwttwssswttcwx",
    ".xwwwwssswwwwxx",
    ".xwwwwssswxxx",
    ".xwwwxxssxx",
    ".xwxx..xx",
    "..x",
  ],
  // Toadstool
  [
    ".....xxxxx",
    "....xrrssrx",
    "...xrwwwrrrx",
    "..xrrwsrrrrrx",
    ".xwsrrrrrrswxx",
    ".xwrrrswrrswrx",
    "xrrrwwwsrrrrrdx",
    "xdrwwsrrrdddrdx",
    "xdddrdddddddddx",
    ".xxssyyyyssyxx",
    "...xxswwwsxx",
    ".....xwwwsx",
    "....xwwwwssx",
    "...cxwwwsssxct",
    "..xtxxxxxxxccx",
  ],
  // Camera
  [
    ".....xxxxx",
    "....xgggggx",
    "..xxkkkkkkxxx",
    "xxwwgggggggwwxx",
    "xgwgnnnnnngggkx",
    "xnnnxlggxnnrrnx",
    "xnnxglakgxnnnnx",
    "xnnxlixxkxnnnnx",
    "xnnxxkikxxnnnnx",
    "xnnnxxxxnnnnnnx",
    "xngggggggggggkx",
    "xxxxxxxxxxxxxxx",
  ],
  // Feather
  [
    "...........xxx",
    ".........xwwwx",
    "........xwlwix",
    ".......xwlwaix",
    "......xwlwaix",
    ".....xwlwaiix",
    "....xwlwaiix",
    "....xlwaixx",
    "...xlwaiix",
    "...xwaixx",
    "..xwyxx",
    "..xyx",
    ".xyx",
    "xyx",
    "xx",
  ],
  // Hot chocolate
  [
    ".....w...l",
    "....w...l",
    ".....w...l",
    "....s...g",
    "..xxxxxxxxx",
    ".xwwwgggggwxx",
    ".xbbbbooooborx",
    ".xrrssrrrrrxox",
    ".xrrssrrrrrxrx",
    ".xrrrrrrrrrxrx",
    ".xdrrrrrrrdxx",
    "..xdddddddx",
    "...xxxxxxx",
    "..xwwwwwwwx",
    "...xxxxxxx",
  ],
  // Folded letter
  [
    "......x",
    ".....xsx",
    "....xswsx",
    "...xswffwx",
    "..xswffffsx",
    ".xswffffwssx",
    "xwswsssssswsx",
    "xsowssbbssosx",
    "xsyowbrrbowyx",
    "xsyyobddboyyx",
    "xsyyssbbssyyx",
    "xsyyssssssyyx",
    "xsssoooooossx",
    "xxxxxxxxxxxxx",
  ],
  // Heart
  [
    "..xxxx...xxxx",
    ".xrssrx.xrddrx",
    "xrwwrrrxrrrrrdx",
    "xrwrrrrrrrrrrdx",
    "xrrrrrrrrrrrrdx",
    "xrrrrrrrrrrrddx",
    ".xrrrrrrrrrddx",
    "..xrrrrrrrddx",
    "...xrrrrrddx",
    "....xrrrddx",
    ".....xrddx",
    "......xdx",
    ".......x",
  ],
  // Crescent moon
  [
    "......xyyyx",
    "....xywwyx",
    "...xywwyx",
    "..xywwyx",
    ".xywwwyx",
    ".xywwwyx",
    ".xywwwwyx",
    ".xoywwwwyx",
    "..xoywwwwyxx..y",
    "..xxoywwwwwyyyx",
    "....xoyyyyyyyx",
    ".....xooooox",
    "......xxxxx",
  ],
  // Gem
  [
    "......xx",
    ".....xplx",
    "....xpplvx",
    "...xplplvvx",
    "..xpllplvvvx",
    "..xpppplvvvx",
    "..xppppvvvvx",
    "..xpppvvinvx",
    "..xpppvivnnx",
    "..xvvvviinnx",
    "...xvviinnx",
    "....xviinx",
    ".....xnnx",
    "......xx",
  ],
  // Notebook
  [
    "....xxxxxxxxx",
    "...xwwwwwwwsx",
    "..xwwwwwwwwxx",
    ".xooooooooobx",
    ".xyrrrrrrrrbx",
    ".xyrrwwwrrrbx",
    ".xyrrwwwrrrbx",
    ".xyrrrrrrrrbx",
    ".xyrrrrrrrrbx",
    ".xyrrrrrrrrbx",
    ".xyrrrrrrrrbx",
    ".xyrrrrrrrrbx",
    ".xxxxxxxxxxxx",
  ],
];
function Sprite({ id }) {
  const groups = {};
  items[id].forEach((row, y) =>
    [...row].forEach((color, x) => {
      if (swatches[color]) groups[color] = (groups[color] || "") + "M" + x + " " + y + "h1v1h-1Z";
    }),
  );
  return (
    <svg className="cb-sprite" viewBox="0 0 15 15" aria-hidden="true" shapeRendering="crispEdges">
      {Object.entries(groups).map(([k, d]) => (
        <path key={k} d={d} fill={swatches[k]} />
      ))}
    </svg>
  );
}
// A small original Cyrillic display face. A normal editable heading replaces it on focus.
const alphabet = {
  0: [14, 17, 19, 21, 25, 17, 14],
  1: [4, 12, 4, 4, 4, 4, 14],
  2: [14, 17, 1, 2, 4, 8, 31],
  3: [30, 1, 1, 14, 1, 1, 30],
  4: [2, 6, 10, 18, 31, 2, 2],
  5: [31, 16, 16, 30, 1, 1, 30],
  6: [7, 8, 16, 30, 17, 17, 14],
  7: [31, 1, 2, 4, 8, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 2, 28],
  "№": [18, 26, 26, 22, 22, 18, 18],
  ".": [0, 0, 0, 0, 0, 0, 4],
  "-": [0, 0, 0, 14, 0, 0, 0],

  " ": [0, 0, 0, 0, 0, 0, 0],
  а: [0, 0, 14, 1, 15, 17, 15],
  б: [3, 12, 16, 30, 17, 17, 14],
  в: [0, 0, 30, 17, 30, 17, 30],
  г: [0, 0, 31, 16, 16, 16, 16],
  д: [0, 0, 14, 10, 10, 10, 31, 17],
  е: [0, 0, 14, 17, 31, 16, 14],
  ё: [10, 0, 14, 17, 31, 16, 14],
  ж: [0, 0, 21, 21, 14, 21, 21],
  з: [0, 0, 30, 1, 14, 1, 30],
  и: [0, 0, 17, 19, 21, 25, 17],
  й: [10, 4, 17, 19, 21, 25, 17],
  к: [0, 0, 17, 18, 28, 18, 17],
  л: [0, 0, 15, 9, 9, 9, 17],
  м: [0, 0, 17, 27, 21, 17, 17],
  н: [0, 0, 17, 17, 31, 17, 17],
  о: [0, 0, 14, 17, 17, 17, 14],
  п: [0, 0, 31, 17, 17, 17, 17],
  р: [0, 0, 30, 17, 17, 17, 30, 16, 16],
  с: [0, 0, 15, 16, 16, 16, 15],
  т: [0, 0, 31, 4, 4, 4, 4],
  у: [0, 0, 17, 17, 17, 17, 15, 1, 14],
  ф: [0, 4, 14, 21, 21, 21, 14, 4],
  х: [0, 0, 17, 10, 4, 10, 17],
  ц: [0, 0, 18, 18, 18, 18, 31, 1],
  ч: [0, 0, 17, 17, 15, 1, 1],
  ш: [0, 0, 21, 21, 21, 21, 31],
  щ: [0, 0, 21, 21, 21, 21, 31, 1],
  ъ: [0, 0, 24, 8, 14, 9, 14],
  ы: [0, 0, 17, 17, 29, 21, 29],
  ь: [0, 0, 16, 16, 30, 17, 30],
  э: [0, 0, 30, 1, 15, 1, 30],
  ю: [0, 0, 23, 21, 29, 21, 23],
  я: [0, 0, 15, 17, 15, 9, 17],
  А: [14, 17, 17, 31, 17, 17, 17],
  Б: [31, 16, 16, 30, 17, 17, 30],
  В: [30, 17, 17, 30, 17, 17, 30],
  Г: [31, 16, 16, 16, 16, 16, 16],
  Д: [6, 10, 10, 10, 10, 10, 31, 17],
  Е: [31, 16, 16, 30, 16, 16, 31],
  Ж: [21, 21, 21, 14, 21, 21, 21],
  З: [30, 1, 1, 14, 1, 1, 30],
  И: [17, 17, 19, 21, 25, 17, 17],
  К: [17, 18, 20, 24, 20, 18, 17],
  Л: [15, 9, 9, 9, 9, 17, 17],
  М: [17, 27, 21, 21, 17, 17, 17],
  Н: [17, 17, 17, 31, 17, 17, 17],
  О: [14, 17, 17, 17, 17, 17, 14],
  П: [31, 17, 17, 17, 17, 17, 17],
  Р: [30, 17, 17, 30, 16, 16, 16],
  С: [15, 16, 16, 16, 16, 16, 15],
  Т: [31, 4, 4, 4, 4, 4, 4],
  У: [17, 17, 17, 15, 1, 1, 14],
  Ф: [4, 14, 21, 21, 14, 4, 4],
  Х: [17, 17, 10, 4, 10, 17, 17],
  Ч: [17, 17, 17, 15, 1, 1, 1],
  Ш: [21, 21, 21, 21, 21, 21, 31],
  Э: [30, 1, 1, 15, 1, 1, 30],
  Я: [15, 17, 17, 15, 9, 17, 17],
};
function PixelTitle({ title }) {
  if (!title || title.length > 17 || [...title].some((c) => !alphabet[c])) return null;
  let d = "",
    x = 0;
  for (const c of title) {
    alphabet[c].forEach((bits, y) => {
      for (let a = 0; a < 5; a++) if (bits & (16 >> a)) d += "M" + (x + a) + " " + y + "h1v1h-1Z";
    });
    if (c === "№") {
      d += "M" + (x + 5) + " 0h3v3h-3z M" + (x + 5) + " 4h3v1h-3z";
      x += 9;
    } else x += c === " " ? 4 : 6;
  }
  return (
    <svg
      className="cb-title"
      aria-hidden="true"
      width={x * (x > 81 ? 4 : 5)}
      height="45"
      viewBox={"0 0 " + x + " 9"}
      preserveAspectRatio="xMinYMid meet"
      shapeRendering="crispEdges"
    >
      <path fill="currentColor" d={d} />
    </svg>
  );
}
function Chevron({ reverse = false }) {
  return (
    <svg
      width="12"
      height="21"
      viewBox="0 0 4 7"
      aria-hidden="true"
      shapeRendering="crispEdges"
      style={reverse ? { transform: "scaleX(-1)" } : undefined}
    >
      <path fill="currentColor" d="M3 0h1v1H3v1H2v1H1v1h1v1h1v1h1v1H3V6H2V5H1V4H0V3h1V2h1V1h1z" />
    </svg>
  );
}
export function Cabin({ notes, active, go }) {
  const at = Math.max(
    0,
    notes.findIndex((n) => n.id === active.id),
  );
  const [preview, setPreview] = useState(null);
  const offset = Math.min(Math.max(0, notes.length - 7), Math.max(0, at - 2));
  const step = (d) => go(notes[(at + notes.length + d) % notes.length].id);
  return (
    <div className="cabin-x">
      <div className="cb-diary">
        <div className="cb-header">
          <Sprite id={12} />
          <span>Дневник</span>
          <em>
            {String(at + 1).padStart(2, "0")} / {notes.length}
          </em>
          <Tools />
        </div>
        <div className="cb-scroll" key={active.id}>
          <div className="cb-page">
            <PixelTitle title={active.title} />
            <Editor note={active} />
          </div>
        </div>
        <div className="cb-end" aria-hidden="true">
          <i />
          <b />
          <i />
        </div>
      </div>
      <nav className="cb-bar" aria-label="Страницы дневника">
        <button
          className="cb-step"
          title="Предыдущая запись"
          aria-label="Предыдущая запись"
          onClick={() => step(-1)}
        >
          <Chevron />
        </button>
        {notes.slice(offset, offset + 7).map((n) => (
          <button
            type="button"
            className="cb-tile"
            key={n.id}
            aria-pressed={n.id === active.id}
            aria-label={n.title || "Без названия"}
            onClick={() => go(n.id)}
            onFocus={() => setPreview(n.id)}
            onBlur={() => setPreview(null)}
            onMouseEnter={() => setPreview(n.id)}
            onMouseLeave={() => setPreview(null)}
          >
            <Sprite id={n.id % 12} />
            {preview === n.id && <span className="cb-tip">{n.title || "Без названия"}</span>}
          </button>
        ))}
        <button
          className="cb-step"
          title="Следующая запись"
          aria-label="Следующая запись"
          onClick={() => step(1)}
        >
          <Chevron reverse />
        </button>
      </nav>
    </div>
  );
}
