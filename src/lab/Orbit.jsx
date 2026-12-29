import React, { useState, useLayoutEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, Maximize, Minimize, Orbit as OrbitIcon } from "lucide-react";
import { Editor, Tools } from "./common";

// Positions match the projection in scripts/orbit-art.mjs.
const worlds = [
  [284, 339, 83, "#ffca91"],
  [142, 138, 20, "#eadbc7"],
  [421, 123, 33, "#9fbdff"],
  [509, 295, 15, "#d4d8f8"],
  [461, 457, 25, "#ffab92"],
  [231, 559, 17, "#d6b3ff"],
  [100, 285, 15.5, "#79e5ee"],
];
const label = (n) => n.title.trim() || "Без названия";

function Planet({ note, slot, current, select }) {
  const [x, y, r, tone] = worlds[slot];
  const size = 2 * r + 20;
  return (
    <button
      type="button"
      className={"orb-world" + (slot === 0 ? " orb-saturn" : "")}
      title={label(note)}
      aria-label={label(note)}
      aria-pressed={current}
      onClick={select}
      style={{ left: x, top: y, width: size, height: size, "--orb-tone": tone }}
    >
      <span className="orb-ring" aria-hidden="true" />
      <span className="orb-caption">{label(note)}</span>
    </button>
  );
}
export function Orbit({ notes, active, go, mini }) {
  const [focus, expand] = useState(false);
  const body = useRef(null);
  const previous = useRef(active.id);
  useLayoutEffect(() => {
    if (previous.current === active.id) return;
    previous.current = active.id;
    if (mini || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    body.current.animate(
      [
        { opacity: 0.55, transform: "translateY(7px)" },
        { opacity: 1, transform: "translateY(0px)" },
      ],
      { duration: 280, easing: "ease-out" },
    );
  }, [active.id, mini]);
  const position = Math.max(
    0,
    notes.findIndex((n) => active.id === n.id),
  );
  const offset = Math.min(
    Math.floor(position / worlds.length) * worlds.length,
    Math.max(0, notes.length - worlds.length),
  );
  const bank = notes.slice(offset, offset + worlds.length);
  const step = (d) => go(notes[(position + d + notes.length) % notes.length].id);
  const focusLabel = focus ? "Вернуться к орбитам" : "Развернуть редактор";
  const Toggle = focus ? Minimize : Maximize;
  return (
    <div
      className={"orbit-x" + (focus ? " orb-focus" : "")}
      style={{ "--accent": worlds[position - offset][3] }}
    >
      <div className="orb-space" aria-hidden="true" />
      <div className="orb-header">
        <div className="orb-brand">
          <OrbitIcon size={25} strokeWidth={1.5} />
          Орбиты
        </div>
        <div className="orb-actions">
          <button
            type="button"
            title={focusLabel}
            aria-label={focusLabel}
            aria-pressed={focus}
            onClick={mini ? undefined : () => expand(!focus)}
          >
            <Toggle size={17} />
          </button>
          <Tools />
        </div>
      </div>
      {!focus && (
        <nav aria-label="Заметки на орбитах" className="orb-scene">
          {bank.map((n, j) => (
            <Planet
              key={n.id}
              slot={j}
              current={n.id === active.id}
              note={n}
              select={mini ? undefined : () => go(n.id)}
            />
          ))}
        </nav>
      )}
      <div className="orb-body" key={active.id} ref={body}>
        <Editor note={active} />
      </div>
      <div className="orb-turn">
        <button
          type="button"
          aria-label="Предыдущая заметка"
          title="Предыдущая заметка"
          onClick={mini ? undefined : () => step(-1)}
        >
          <ChevronLeft size={18} />
        </button>
        <span className="orb-numbers">
          <b>{String(position + 1).padStart(2, "0")}</b>
          <span>/</span>
          {String(notes.length).padStart(2, "0")}
        </span>
        <button
          type="button"
          aria-label="Следующая заметка"
          title="Следующая заметка"
          onClick={mini ? undefined : () => step(1)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
