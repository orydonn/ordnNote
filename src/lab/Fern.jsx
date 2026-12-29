import React from "react";
import { Editor, Tools, Steps } from "./common";
import { name } from "./data";

// Rachis intersections, in the coordinates of the original contact print.
const stemPoints = [
  [851, 102],
  [818, 205],
  [809, 302],
  [816, 380],
  [843, 471],
  [905, 581],
];

function PressMark() {
  return (
    <svg width="26" height="32" viewBox="0 0 26 32" fill="currentColor" aria-hidden="true">
      <g transform="rotate(18 13 16)">
        <path d="M12.5 31Q10 19 14 4Q12 21 13.7 31Z M13 10Q11 4 15 1Q16 6 13 10Z" />
        {[0, 1, 2, 3].map((i) => (
          <g key={i} transform={"translate(" + (i === 0 ? 1 : 0) + " " + i * 5.25 + ")"}>
            <path d="M12 12Q6 10 5 5Q11 6 12 12Z M12 14Q13 8 20 7Q18 13 12 14Z" />
          </g>
        ))}
      </g>
    </svg>
  );
}

export function Fern({ notes, active, go, mini }) {
  const index = Math.max(
    0,
    notes.findIndex((n) => active.id === n.id),
  );
  const offset = Math.min(Math.floor(index / 6) * 6, Math.max(0, notes.length - 6));
  const bank = notes.slice(offset, offset + 6);
  const step = (d) => go(notes[(index + d + notes.length) % notes.length].id);
  return (
    <div className="fern-x">
      <div className="fern-head">
        <span className="fern-brand">
          <PressMark />
          Полевые записи
        </span>
        <Tools />
      </div>
      <div className="fern-body lx-scroll" key={active.id}>
        <Editor note={active} />
      </div>
      <nav aria-label="Листья гербария">
        {bank.map((n, i) => (
          <button
            type="button"
            className="fern-dot"
            key={n.id}
            aria-pressed={n.id === active.id}
            aria-label={name(n)}
            style={{ left: stemPoints[i][0], top: stemPoints[i][1] }}
            onClick={mini ? undefined : () => go(n.id)}
          >
            <span className="fern-tag">{i + 1 + offset}</span>
            <span className="fern-name">{name(n)}</span>
          </button>
        ))}
      </nav>
      <div className="fern-base">
        <span>
          Лист {index + 1} из {notes.length}
        </span>
        <Steps step={step} />
      </div>
    </div>
  );
}
