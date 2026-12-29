import React from "react";
import {
  Sprout,
  Sunrise,
  Coffee,
  Feather,
  Orbit,
  Cherry,
  Flower,
  Diamond,
  Star,
  Asterisk,
  Cloud,
  Disc3,
  BookOpen,
} from "lucide-react";
import { Editor, Tools, Steps } from "./common";
import { name, pad } from "./data";
const colors = [
  "#154526",
  "#e14c26",
  "#ecdfb0",
  "#1b4297",
  "#e8a82c",
  "#702436",
  "#2b6456",
  "#f37147",
  "#ded2a0",
  "#382c51",
  "#8e4a31",
  "#5d7342",
];
const symbols = [
  Sunrise,
  Disc3,
  Cherry,
  Orbit,
  Flower,
  Sprout,
  Feather,
  Diamond,
  Asterisk,
  Cloud,
  Star,
  Coffee,
];
const widths = [66, 70, 62, 81, 62, 73];
export function Books({ active, notes, go, step, save }) {
  const i = notes.indexOf(active);
  const rest = Array.from({ length: 6 }, (_, j) => notes[(i - 6 + j + notes.length) % notes.length]);
  return (
    <div className="books-x">
      <aside>
        {rest.map((n, j) => {
          const Icon = symbols[n.id % 12];
          return (
            <button
              className={"spine spine" + j}
              key={n.id}
              style={{
                width: widths[j],
                backgroundColor: colors[n.id % 12],
                color: [2, 4, 8].includes(n.id % 12) ? "#382916" : "#fff1c7",
              }}
              onClick={() => go(n.id)}
              title={name(n)}
            >
              <small>{pad(n.id + 1)}</small>
              <b>{name(n)}</b>
              <Icon size={34} strokeWidth={1.35} />
              <i />
            </button>
          );
        })}
      </aside>
      <section className="binding" style={{ "--cloth": colors[active.id % 12] }}>
        <article>
          <div className="story-bar">
            <BookOpen size={19} />
            Записная книжка
            <Tools />
          </div>
          <button
            className="red-tape"
            title={active.mark ? "Снять закладку" : "Заложить страницу"}
            aria-pressed={!!active.mark}
            onClick={() => save(active, { mark: !active.mark })}
          >
            <span />
          </button>
          <div className="printed lx-scroll" key={active.id}>
            <Editor note={active} />
          </div>
          <footer>
            <span>
              {pad(i + 1)} / {pad(notes.length)}
            </span>
            <Steps step={step} />
          </footer>
        </article>
      </section>
    </div>
  );
}
