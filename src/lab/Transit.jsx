import React from "react";
import { ArrowUpRight, TramFront } from "lucide-react";
import { Editor, Steps, Tools } from "./common";
import { name, pad } from "./data";
const stations = [
  [87, 185, 0, 14, -38],
  [262, 226, 0, -12, -46],
  [490, 144, 1, 9, -46],
  [96, 371, 1, 16, 6],
  [213, 347, 2, -170, -44],
  [354, 480, 3, 15, -42],
  [454, 553, 3, 14, 7],
  [350, 314, 0, 17, -47],
  [501, 335, 0, 3, -50],
  [202, 546, 2, -178, 0],
  [106, 497, 1, -105, -50],
  [461, 236, 2, 20, -7],
];
const colors = ["#ee4727", "#165bca", "#168355", "#ecb118"];
const lines = [
  "M-15 185H209Q221 185 231 195L340 304Q350 314 363 314H469Q480 314 491 325L633 467Q644 478 657 478H827",
  "M-20 447H7Q20 447 30 437L86 381Q96 371 110 371H279Q293 371 304 360L476 188Q490 174 490 157V-10",
  "M710 126H583Q571 126 561 136L471 226Q461 236 446 236H336Q324 236 313 247L212 348Q202 358 202 373V697",
  "M-25 497H317Q337 497 347 487L405 429Q418 416 405 403L377 375Q366 364 366 351V334M354 480L419 545Q428 553 438 553H648",
];
export function Transit({ notes, go, active, step }) {
  const k = notes.indexOf(active),
    start = Math.min(Math.floor(k / 12) * 12, notes.length - 12);
  const visible = notes.slice(start, start + 12);
  const [, , t] = stations[k - start];
  return (
    <div className="tube-x" style={{ "--route": colors[t] }}>
      <div className="tube-grid" />
      <svg className="tube-path" viewBox="0 0 1100 684">
        <path
          d="M170 -35 C120 110 456 100 387 257 S 217 461 275 535 S 331 612 259 720"
          strokeWidth="31"
          stroke="#abd9ef"
          fill="none"
        />
        {lines.map((l, i) => (
          <path key={l} d={l} fill="none" stroke={colors[i]} strokeWidth={12} strokeLinecap="round" />
        ))}
        <path
          d="M162 685 83 603Q72 592 85 579L178 486Q190 474 207 474H272Q285 474 285 459V355"
          fill="none"
          stroke="#8250aa"
          strokeWidth="11"
        />
        {[
          [202, 474],
          [350, 314],
          [202, 497],
          [285, 371],
          [469, 236],
          [202, 371],
          [366, 314],
          [167, 497],
          [406, 258],
          [521, 553],
          [202, 620],
          [458, 314],
          [321, 285],
          [147, 185],
          [310, 185],
          [103, 561],
          [485, 412],
        ].map(([a, b], i) => (
          <circle cx={a} cy={b} r="5.6" fill="#faf7ec" key={i} />
        ))}
        <path
          d="M350 314 L366 314 L366 334 M202 474V497"
          stroke="#262823"
          strokeWidth="20"
          strokeLinecap="round"
        />
        <path
          d="M350 314 L366 314 L366 334 M202 474V497"
          stroke="white"
          strokeWidth="13"
          strokeLinecap="round"
        />
      </svg>
      <div className="tube-key">
        <span>
          <TramFront size={24} />
        </span>
        Линии
      </div>
      <div className="tube-num n1">1</div>
      <div className="tube-num n2">2</div>
      <div className="tube-num n3">3</div>
      <div className="tube-stops">
        {visible.map((n, i) => {
          const [a, b, t, xx, yy] = stations[i];
          return (
            <button
              key={n.id}
              style={{ left: a, top: b, "--dot": colors[t] }}
              title={name(n)}
              aria-label={name(n)}
              aria-pressed={active.id === n.id}
              onClick={() => go(n.id)}
            >
              <i />
              <span
                className="lx-clip"
                style={{
                  left: xx < 0 ? "auto" : xx + 16,
                  right: xx < 0 ? 27 : "auto",
                  top: yy + 19,
                  maxWidth: xx < 0 ? Math.min(151, a - 20) : Math.min(151, 619 - a - xx),
                }}
              >
                {name(n)}
              </span>
            </button>
          );
        })}
      </div>
      <article className="tube-ticket">
        <header style={{ color: t === 3 ? "#171b27" : "white" }}>
          <span>Линия {t + 1}</span>
          <ArrowUpRight />
          <Tools />
        </header>
        <div className="ticket-write lx-scroll" key={active.id}>
          <Editor note={active} />
        </div>
        <footer>
          <span className="ticket-number">№ {pad(k + 1)}</span>
          <div className="ticket-code" />
          <Steps step={step} />
        </footer>
      </article>
    </div>
  );
}
