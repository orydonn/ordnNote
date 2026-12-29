import React, { useEffect, useRef, useState } from "react";
import {
  Building2,
  AudioLines,
  Snowflake,
  Disc3,
  LampDesk,
  Leaf,
  Coffee,
  TramFront,
  Shapes,
  CloudRain,
  Clapperboard,
  Mail,
  NotebookPen,
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Editor } from "./common";
import { name, pad } from "./data";

const letters = "QWERASDFZXCV";
const glyphs = [
  Building2,
  AudioLines,
  Snowflake,
  Disc3,
  LampDesk,
  Leaf,
  Coffee,
  TramFront,
  Shapes,
  CloudRain,
  Clapperboard,
  Mail,
];
const tones = [
  "porcelain",
  "porcelain",
  "porcelain",
  "smoke",
  "porcelain",
  "porcelain",
  "porcelain",
  "smoke",
  "nickel",
  "nickel",
  "nickel",
  "smoke",
];
const sizes = [15, 16, 17.5, 19, 21];

function Dial({ mini, size, setSize }) {
  const drag = useRef(null);
  const onDown = (e) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, size, moved: false };
  };
  const onMove = (e) => {
    if (!drag.current || drag.current.stopped) return;
    const steps = Math.round((drag.current.y - e.clientY) / 13);
    if (steps) drag.current.moved = true;
    if (drag.current.moved) setSize(Math.max(0, Math.min(sizes.length - 1, drag.current.size + steps)));
  };
  return (
    <div className="kx-dial-frame">
      <i>A</i>
      <i>A</i>
      <div className="kx-dial-ticks" />
      <button
        className="kx-dial"
        type="button"
        aria-label="Размер текста"
        title="Размер текста. Нажми или потяни вверх и вниз"
        onPointerDown={mini ? undefined : onDown}
        onPointerMove={mini ? undefined : onMove}
        onLostPointerCapture={
          mini
            ? undefined
            : () => {
                if (drag.current) drag.current.stopped = true;
              }
        }
        onClick={
          mini
            ? undefined
            : (e) => {
                if (!e.detail || !drag.current?.moved) setSize((size + 1) % sizes.length);
                drag.current = null;
              }
        }
      >
        <span style={{ transform: "rotate(" + (size - 2) * 56 + "deg)" }} />
      </button>
    </div>
  );
}

function Signal({ note }) {
  // A compact fingerprint of the words, like a waveform on an old sampler.
  const values = (note.body || note.title || " ").trim().split(/\s+/);
  return (
    <svg className="kx-signal" viewBox="0 0 202 46" aria-hidden="true">
      {Array.from({ length: 51 }, (_, i) => {
        const sample = values[i % values.length].length;
        const envelope = 0.33 + 0.67 * Math.abs(Math.sin(0.154 * i + note.id * 0.69));
        const height = Math.ceil(Math.min(22, sample * 1.6 + 2) * envelope);
        return <rect key={i} x={i * 4} y={23 - height} width="2.4" height={height * 2} fill="currentColor" />;
      })}
    </svg>
  );
}

function Cap({ tone, hotKey, title, Icon, command, mini, selected, onPress }) {
  const caption = title || "Без названия";
  return (
    <button
      type="button"
      className={"kx-cap kx-" + tone + (command ? " kx-control" : "")}
      aria-label={caption}
      aria-pressed={command ? undefined : selected}
      title={hotKey + "  ·  " + caption}
      onClick={mini ? undefined : onPress}
    >
      <span className="kx-shell">
        <span className="kx-face">
          <span className="kx-legend">{hotKey}</span>
          {!command && <i className="kx-led" />}
          <Icon className="kx-glyph" size={command ? 22 : 28} strokeWidth={1.85} />
          <span className="kx-caption">{caption}</span>
        </span>
      </span>
    </button>
  );
}

export function Keys({ notes, active, go, mini, find, create }) {
  const [size, setSize] = useState(2);
  const index = Math.max(
    0,
    notes.findIndex((n) => active.id === n.id),
  );
  const start = Math.min(
    Math.floor(index / letters.length) * letters.length,
    Math.max(0, notes.length - letters.length),
  );
  const bank = notes.slice(start, start + letters.length);
  const words = (active.body.replace(/^- \[[xX ]\] /gm, "").match(/[\p{L}\p{N}]+/gu) || []).length;
  const wordForm =
    words % 100 >= 11 && words % 100 <= 14
      ? "слов"
      : words % 10 === 1
        ? "слово"
        : words % 10 >= 2 && words % 10 <= 4
          ? "слова"
          : "слов";
  useEffect(() => {
    if (mini) return;
    function press(e) {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey || e.shiftKey || e.ctrlKey || e.metaKey)
        return;
      if (
        e.target.closest?.(
          '[contenteditable],textarea,input,select,[role="textbox"],[role="dialog"],[role="menu"]',
        )
      )
        return;
      if (!/^Key[A-Z]$/.test(e.code)) return;
      const n = bank[letters.indexOf(e.code.slice(3))];
      if (n) {
        e.preventDefault();
        go(n.id);
      }
    }
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, [mini, go, bank]);

  const step = (dir) => go(notes[(index + dir + notes.length) % notes.length].id);
  return (
    <div className="keys-x" style={{ "--fs": sizes[size] + "px", "--h2": sizes[size] + 4 + "px" }}>
      <i className="kx-bolt" />
      <i className="kx-bolt" />
      <i className="kx-bolt" />
      <i className="kx-bolt" />
      <div className="kx-console">
        <div className="kx-header">
          <div className="kx-print">
            <div className="kx-brand">
              <span className="kx-symbol">
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
              ordnNote
            </div>
            <div className="kx-model">
              <b>K–12</b> Клавиши
            </div>
          </div>
          <div className="kx-grill" aria-hidden="true" />
          <Dial size={size} setSize={setSize} mini={mini} />
        </div>
        <div className="kx-keys">
          {bank.map((note, i) => (
            <Cap
              key={note.id}
              title={name(note)}
              hotKey={letters[i]}
              Icon={glyphs[note.id] || NotebookPen}
              tone={note.id === active.id ? "orange" : tones[i]}
              selected={note.id === active.id}
              mini={mini}
              onPress={() => go(note.id)}
            />
          ))}
        </div>
        <div className="kx-commands">
          <Cap
            command
            tone="smoke"
            title="Поиск"
            hotKey="⌘ K"
            Icon={Search}
            mini={mini}
            onPress={() => find()}
          />
          <Cap
            command
            tone="orange"
            title="Новая заметка"
            hotKey="⌘ N"
            Icon={Plus}
            mini={mini}
            onPress={() => create()}
          />
        </div>
      </div>
      <div className="kx-display">
        <div className="kx-glass">
          <div className="kx-status">
            <div className="kx-position">
              <span>{pad(index + 1)}</span> / {pad(notes.length)}
            </div>
            <Signal note={active} />
          </div>
          <div className="kx-scroll" key={active.id}>
            <Editor note={active} />
          </div>
          <div className="kx-foot">
            <span className="kx-keycode">{letters[index - start]}</span>
            <span>
              {words} {wordForm}
            </span>
            <div className="kx-step">
              <button
                type="button"
                title="Предыдущая заметка"
                aria-label="Предыдущая заметка"
                onClick={mini ? undefined : () => step(-1)}
              >
                <ChevronLeft size={22} strokeWidth={2.2} />
              </button>
              <button
                type="button"
                title="Следующая заметка"
                aria-label="Следующая заметка"
                onClick={mini ? undefined : () => step(1)}
              >
                <ChevronRight size={22} strokeWidth={2.2} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
