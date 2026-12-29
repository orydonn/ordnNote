import React, { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Editor, Tools } from "./common";
import { name, pad } from "./data";
const palettes = [
  ["#ffd033", "#161613"],
  ["#fd7140", "#181813"],
  ["#bdaceb", "#261c29"],
  ["#1543cd", "#f7f4df"],
  ["#eb99b6", "#201521"],
  ["#267752", "#f7eac8"],
  ["#d5e66e", "#28231c"],
  ["#20211d", "#faf6de"],
  ["#fff8df", "#191b12"],
  ["#8fc5e4", "#13181d"],
  ["#cc4141", "#ffefc3"],
  ["#efb041", "#211a15"],
];
const patterns = [
  <g>
    {Array.from({ length: 13 }, (_, i) => (
      <ellipse
        key={i}
        cx="123"
        cy="69"
        rx={105 - i * 6.9}
        ry={60 - i * 4.4}
        fill="none"
        stroke="currentColor"
        strokeWidth="3.3"
      />
    ))}
  </g>,
  <g>
    {[0, 1, 2, 3, 4, 5, 6].map((i) => (
      <path
        key={i}
        d={"M0 " + (20 + i * 16) + " Q36 -8 75 13T154 8T255 2"}
        transform={"translate(0 " + i * 16 + ")"}
        fill="none"
        stroke="currentColor"
        strokeWidth="8"
      />
    ))}
  </g>,
  <g>
    {Array.from({ length: 12 }, (_, i) => (
      <rect key={i} x="117" y="-2" width="10" height="140" transform={"rotate(" + i * 15 + " 122 68)"} />
    ))}
  </g>,
  <g>
    {Array.from({ length: 32 }, (_, i) => (
      <rect
        key={i}
        width="30"
        height="31"
        x={(i % 8) * 30 + (Math.floor(i / 8) % 2 ? 31 : 1)}
        y={Math.floor(i / 8) * 31}
        opacity={i % 2 === 0 ? 1 : 0}
      />
    ))}
  </g>,
  <g>
    {[0, 1, 2, 3].map((i) => (
      <path key={i} d="M56 3Q-37 59 56 132Z" transform={"translate(" + i * 58 + " 0)"} />
    ))}
  </g>,
  <g>
    {Array.from({ length: 7 }, (_, i) => (
      <ellipse key={i} cx="125" cy="65" rx="21" ry="64" transform={"rotate(" + i * 26 + " 125 65)"} />
    ))}
  </g>,
  <path d="M0 121L71 8h55L56 121zm75 0L146 8h55l-71 113zm75 0L221 8h55l-71 113z" />,
  <g>
    {[0, 1, 2].map((i) => (
      <path
        key={i}
        d="M-5 80 Q30 17 58 80T119 80T181 80T245 80"
        transform={"translate(0 " + (i * 27 - 27) + ")"}
        stroke="currentColor"
        strokeWidth="15"
        fill="none"
      />
    ))}
  </g>,
  <g>
    <path d="M0 130L111 0L120 130L225 0L250 130Z" />
  </g>,
];
function Shape({ id }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 245 135" fill="currentColor">
      {patterns[id % patterns.length]}
    </svg>
  );
}
export function Mosaic({ notes, active, go }) {
  const [cells, setCells] = useState([0, 5, 2, 3, 7, 6, 4, 1]);
  const ids = cells.map((id, i) =>
    id === active.id ? notes.find((n) => n.id !== active.id && !cells.includes(n.id)).id : id,
  );
  const [bg, ink] = palettes[active.id % 12];
  const open = (id, i) => {
    const copy = ids.slice();
    copy[i] = active.id;
    setCells(copy);
    go(id);
  };
  return (
    <div className="mosaic-x">
      {ids.map((id, i) => {
        const n = notes.find((x) => x.id === id);
        const [back, color] = palettes[n.id % 12];
        return (
          <button
            key={i}
            className={"mos-cell mos" + i}
            style={{ backgroundColor: back, color }}
            title={name(n)}
            onClick={() => open(n.id, i)}
          >
            <Shape id={id} />
            <div>
              <span className="lx-clip">{name(n)}</span>
              <ArrowUpRight size={19} />
            </div>
          </button>
        );
      })}
      <section
        className="mos-paper"
        style={{
          backgroundColor: bg,
          color: ink,
          "--text": ink,
          "--muted": ink,
          "--accent": ink,
          "--on-accent": bg,
          "--panel": bg,
        }}
      >
        <header>
          <span>{pad(notes.indexOf(active) + 1)}</span>
          <div className="mos-stamp">
            <Shape id={active.id} />
          </div>
          <Tools />
        </header>
        <div className="mos-write lx-scroll" key={active.id}>
          <Editor note={active} />
        </div>
      </section>
    </div>
  );
}
