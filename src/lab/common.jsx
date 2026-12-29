import React, { createContext, useContext, useLayoutEffect, useRef, useState } from "react";
import { Search, Plus, ChevronRight, ChevronLeft, X, CornerDownLeft } from "lucide-react";
import { Blocks } from "../modern/Blocks";
import { name, pad } from "./data";
export const Desk = createContext(null);
export function Editor({ note, compact = false }) {
  const { save, mini } = useContext(Desk);
  const ref = useRef();
  const titleClass = note.title.length > 36 ? "lx-title is-long" : "lx-title";
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && el !== document.activeElement && el.textContent !== note.title) el.textContent = note.title;
  }, [note.id, note.title]);
  return (
    <div className="lx-editor" key={note.id}>
      {mini ? (
        <h1 className={titleClass}>{name(note)}</h1>
      ) : (
        <h1
          className={titleClass}
          ref={ref}
          aria-label="Заголовок"
          role="textbox"
          contentEditable="plaintext-only"
          spellCheck={false}
          onInput={(e) => save(note, { title: e.currentTarget.textContent.replace(/\n/g, " ") })}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.parentElement.querySelector(".mb-text")?.focus();
            }
          }}
        />
      )}
      <Blocks value={note.body} compact={compact} mini={mini} onChange={(body) => save(note, { body })} />
    </div>
  );
}
export function Tools() {
  const { find, create } = useContext(Desk);
  return (
    <div className="lx-tools">
      <button title="Поиск (⌘K)" aria-label="Поиск" onClick={() => find()}>
        <Search size={19} />
      </button>
      <button title="Новая заметка (⌘N)" aria-label="Новая заметка" onClick={() => create()}>
        <Plus size={21} />
      </button>
    </div>
  );
}
export function Steps({ step }) {
  return (
    <div className="lx-steps">
      <button aria-label="Предыдущая заметка" title="Предыдущая заметка" onClick={() => step(-1)}>
        <ChevronLeft size={20} />
      </button>
      <button aria-label="Следующая заметка" title="Следующая заметка" onClick={() => step(1)}>
        <ChevronRight size={20} />
      </button>
    </div>
  );
}
export function Finder() {
  const { notes, go, create, close } = useContext(Desk);
  const [q, setQ] = useState(""),
    [cursor, set] = useState(0);
  const ref = useRef();
  const filtered = notes.filter((n) =>
    (n.title + " " + n.body).toLowerCase().includes(q.trim().toLowerCase()),
  );
  function keys(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (filtered.length) go(filtered[cursor].id);
      else create(q);
      return;
    }
    if (!filtered.length || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const x = (cursor + filtered.length + (e.key === "ArrowDown" ? 1 : -1)) % filtered.length;
    set(x);
    ref.current.children[x]?.scrollIntoView({ block: "nearest" });
  }
  return (
    <div
      className="lx-shade"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className="lx-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Поиск по заметкам"
        onKeyDown={keys}
      >
        <div className="lx-query">
          <Search size={20} />
          <input
            autoFocus
            aria-label="Поиск по заметкам"
            value={q}
            placeholder="Заголовок или фрагмент текста"
            onChange={(e) => {
              setQ(e.target.value);
              set(0);
            }}
          />
          <button aria-label="Закрыть" onClick={close}>
            <X size={20} />
          </button>
        </div>
        <div ref={ref} className="lx-scroll">
          {filtered.map((n, i) => (
            <button
              className={i === cursor ? "is-current" : ""}
              onClick={() => go(n.id)}
              onPointerMove={() => set(i)}
              key={n.id}
            >
              <small>{pad(n.id + 1)}</small>
              <span>
                <b>{name(n)}</b>
                <span>{n.body.split("\n")[0]}</span>
              </span>
              {i === cursor && <CornerDownLeft size={16} />}
            </button>
          ))}
        </div>
        <button className="lx-new" onClick={() => create(q)}>
          <Plus size={18} />
          <span>
            <span>{q.trim() ? "Создать «" + q.trim() + "»" : "Новая заметка"}</span>
          </span>
        </button>
      </div>
    </div>
  );
}
