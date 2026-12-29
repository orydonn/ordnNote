import React, { useState } from "react";
import { Pin, Check, Box, Armchair, Disc3, Monitor, Notebook, Leaf, Image } from "lucide-react";
import { Editor, Tools, Steps } from "./common";
import { name, pad } from "./data";
const items = [
  [391, 261, "Компьютер", Monitor, 4],
  [167, 341, "Диван", Armchair, 6],
  [292, 409, "Книги", Notebook, 11],
  [396, 463, "Проигрыватель", Disc3, 3],
  [517, 347, "Фикус", Leaf, 5],
  [123, 265, "Постер", Image, 8],
];
export function Room({ notes, active, go, step, prefs, configure }) {
  const [choosing, pick] = useState(false);
  const slots = prefs.slots ?? items.map((t) => t[4]);
  const current = slots.indexOf(active.id);
  const [, , label, Icon] = items[current] || [0, 0, "Заметки", Notebook];
  const set = (i) => {
    const a = slots.slice();
    if (current >= 0) a[current] = a[i];
    a[i] = active.id;
    configure({ slots: a });
    pick(false);
  };
  return (
    <div className="studio3">
      <header>
        <span className="room-logo">
          <Box size={21} />
        </span>
        Комната Ильи
        <Tools />
      </header>
      <div className="workshop">
        <div className="tiny-model" />
        {items.map(([x, y, item], i) => {
          const n = notes.find((n) => n.id === slots[i]);
          return (
            <button
              key={i}
              style={{ left: x, top: y }}
              className="hotspot"
              aria-label={item + " — " + name(n)}
              aria-pressed={i === current}
              onClick={() => {
                go(n.id);
                pick(false);
              }}
            >
              <i />
              <span>{name(n)}</span>
            </button>
          );
        })}
      </div>
      <div className="room-meta">
        <Icon size={17} />
        {label}
        <button
          className="attach"
          title="Привязать к предмету"
          aria-label="Привязать к предмету"
          onClick={() => pick(!choosing)}
        >
          <Pin size={17} fill={current >= 0 ? "currentColor" : "none"} />
        </button>
        {choosing && (
          <div className="assign">
            <b>Привязать к предмету</b>
            {items.map(([, , title, Symbol], i) => (
              <button key={i} onClick={() => set(i)}>
                <Symbol size={16} />
                {title}
                {current === i && <Check size={16} />}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="room-note lx-scroll" key={active.id}>
        <Editor note={active} />
      </div>
      <div className="room-turn">
        <span>
          {pad(notes.indexOf(active) + 1)}
          <em>/</em>
          {pad(notes.length)}
        </span>
        <Steps step={step} />
      </div>
    </div>
  );
}
