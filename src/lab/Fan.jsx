import React, { useState, useRef } from "react";
import {
  AudioLines,
  Camera,
  Flower,
  Disc3,
  Armchair,
  Feather,
  Sunrise,
  TramFront,
  Palette,
  CloudRain,
  Film,
  Send,
  GripHorizontal,
} from "lucide-react";
import { Editor, Tools, Steps } from "./common";
import { name, pad } from "./data";
const icons = [
  Camera,
  AudioLines,
  Flower,
  Disc3,
  Armchair,
  Feather,
  Sunrise,
  TramFront,
  Palette,
  CloudRain,
  Film,
  Send,
];
const paints = [
  "#ffbe94",
  "#adbadc",
  "#f7f2e7",
  "#f6a1cb",
  "#f8cb6a",
  "#b0d7b4",
  "#e7e6a3",
  "#fe9384",
  "#d8b8ff",
  "#fffaf3",
  "#88d3d5",
  "#fae09c",
];
const tones = [
  "#974510",
  "#495881",
  "#4f6591",
  "#aa3161",
  "#8c4705",
  "#427342",
  "#767425",
  "#bd351a",
  "#7f44ac",
  "#5252ca",
  "#286167",
  "#995731",
];
export function Fan({ notes, active, go, step }) {
  const current = notes.indexOf(active);
  const drag = useRef(null);
  const [offset, slide] = useState(0);
  function begin(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      start: e.clientX,
      scale: e.currentTarget.closest(".fan-x").getBoundingClientRect().width / 1100,
    };
  }
  function move(e) {
    if (!drag.current) return;
    slide(Math.max(-175, Math.min(175, (e.clientX - drag.current.start) / drag.current.scale)));
  }
  function end() {
    if (!drag.current) return;
    if (Math.abs(offset) > 43) step(offset > 0 ? -1 : 1);
    slide(0);
    drag.current = null;
  }
  const group = Array.from({ length: 7 }, (_, j) => notes[(current + notes.length + j - 3) % notes.length]);
  return (
    <div className="fan-x">
      <header>
        <span>Черновики</span>
        <small>
          {pad(current + 1)} / {pad(notes.length)}
        </small>
        <Tools />
      </header>
      {group.map((n, i) => {
        const symbol = n.id % 12,
          Icon = icons[symbol],
          d = i - 3,
          selected = d === 0;
        const shift = selected ? offset / 11 : offset / 55;
        const style = {
          backgroundColor: paints[symbol],
          transform:
            "translate(" +
            (d * 47 + (selected ? offset : 0)) +
            "px," +
            Math.abs(d) * 22 +
            "px) rotate(" +
            (d * 10 + shift) +
            "deg)",
          zIndex: 12 - Math.abs(d),
          "--c": tones[symbol],
          transition: offset ? "none" : undefined,
        };
        return (
          <article key={n.id} style={style} className={"leaflet " + (selected ? "top-leaf" : "")}>
            {selected ? (
              <>
                <div
                  className="fan-drag"
                  onPointerDown={begin}
                  onPointerMove={move}
                  onPointerUp={end}
                  onPointerCancel={() => {
                    drag.current = null;
                    slide(0);
                  }}
                >
                  <Icon size={28} />
                  <GripHorizontal size={26} />
                  <b>{pad(current + 1)}</b>
                </div>
                <div className="fan-write lx-scroll">
                  <Editor note={n} />
                </div>
              </>
            ) : (
              <button
                aria-label={name(n)}
                title={name(n)}
                className={d > 0 ? "right" : ""}
                onClick={() => go(n.id)}
              >
                <Icon size={30} />
                <span className="lx-clip">{name(n)}</span>
              </button>
            )}
          </article>
        );
      })}
      <div className="fan-foot">
        <Steps step={step} />
      </div>
    </div>
  );
}
