import React, { useState, useRef } from "react";
import { Disc3, MoveHorizontal } from "lucide-react";
import { Editor, Steps, Tools } from "./common";
import { name, pad } from "./data";
const inks = [
  "#fb9469",
  "#95abdf",
  "#e3d792",
  "#ff5526",
  "#b0c1a9",
  "#c9bef0",
  "#f9b9dc",
  "#ffc447",
  "#fac598",
  "#efa19c",
  "#c9d463",
  "#a5d6e0",
];
const contrast = [
  "#7b3737",
  "#ffc85d",
  "#477a54",
  "#ffdd68",
  "#eb842b",
  "#f69553",
  "#e43526",
  "#139c92",
  "#db4932",
  "#545193",
  "#6881ef",
  "#e75518",
];
export function Vinyl({ notes, active, go, step, mini }) {
  const gesture = useRef(null);
  const [moving, tilt] = useState(0);
  const index = notes.indexOf(active),
    num = index % 12;
  const side = Math.floor(index / 6),
    label = String.fromCharCode(65 + (side % 26));
  function down(e) {
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    gesture.current = { y: e.clientY, x: e.clientX, scale: el.getBoundingClientRect().width / 540 };
  }
  function change(e) {
    const g = gesture.current;
    if (!g) return;
    const d = (e.clientY - g.y + (g.x - e.clientX) / 2) / g.scale;
    tilt(Math.max(-85, Math.min(85, d * 0.56)));
  }
  function up(e) {
    if (!gesture.current) return;
    const d = moving;
    gesture.current = null;
    tilt(0);
    step(d < -6 ? -1 : 1);
  }
  return (
    <div className="lp-x" style={{ "--sleeve": inks[num], "--label": contrast[num] }}>
      <div className="lp-head">
        <Disc3 size={23} />
        ordn Records
        <Tools />
      </div>
      <div className="lp-stack">
        <button
          className="lp-disc"
          aria-label="Повернуть пластинку"
          title="Повернуть пластинку"
          onPointerDown={down}
          onPointerMove={change}
          onPointerUp={up}
          onPointerCancel={() => {
            gesture.current = null;
            tilt(0);
          }}
          onClick={(e) => {
            if (e.detail === 0) step(1);
          }}
          style={{ "--deg": (index - 3) * 53 + moving - 10 + "deg", transition: moving ? "none" : undefined }}
        >
          <span className="track-texture" />
          <span className="lp-label">
            <strong>{label}</strong>
            <svg viewBox="0 0 200 200">
              <defs>
                <path
                  id={"circle-" + (mini ? "s" : "l")}
                  d="M 100 100 m -83,0 a 83,83 0 1,1 166,0 a 83,83 0 1,1 -166,0"
                />
              </defs>
              <text>
                <textPath href={"#circle-" + (mini ? "s" : "l")} textLength="515">
                  ordnNote ⬤ 33⅓ RPM ⬤ STEREO ⬤ ordnNote ⬤ 33⅓ RPM ⬤ STEREO ⬤{" "}
                </textPath>
              </text>
            </svg>
            <i />
            <u>ordn</u>
            <small>STEREO</small>
          </span>
        </button>
        <article className="sleeve">
          <header>
            <div className="moirem">
              {Array.from({ length: 14 }, (_, i) => (
                <i key={i} style={{ transform: "rotate(" + (i * 180) / 14 + "deg)" }} />
              ))}
            </div>
            <b>ordn</b>
            <span>№ {pad(index + 1)}</span>
          </header>
          <div key={active.id} className="lp-write lx-scroll">
            <Editor note={active} />
          </div>
          <div className="lp-bottom">
            <span>СТОРОНА {label}</span>
            <div className="lp-bars" />
            <span>33⅓</span>
          </div>
        </article>
      </div>
      <footer>
        <button
          className="switchside"
          title="Перевернуть пластинку"
          onClick={() => go(notes[(side + 1) * 6 >= notes.length ? 0 : (side + 1) * 6].id)}
        >
          Сторона {label} <MoveHorizontal size={16} />
        </button>
        <div className="grooves">
          {notes.slice(side * 6, side * 6 + 6).map((n, i) => (
            <button
              key={n.id}
              title={name(n)}
              aria-label={name(n)}
              aria-pressed={n.id === active.id}
              onClick={() => go(n.id)}
            >
              {pad(i + 1)}
            </button>
          ))}
        </div>
        <Steps step={step} />
      </footer>
    </div>
  );
}
