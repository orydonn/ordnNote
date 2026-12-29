import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, FileText, Layers, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { title } from "../model.js";
import { findNotes } from "./board.js";

export function Tool({ name, icon: Icon, children, size = 17, className = "", ...props }) {
  return (
    <button type="button" className={"cv-tool " + className} aria-label={name} title={name} {...props}>
      {Icon && <Icon size={size} />}
      {children}
    </button>
  );
}

function NotePicker({ notes, activeId, add, close }) {
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const items = useMemo(() => findNotes(notes, query, activeId), [notes, query, activeId]);
  const list = useRef();
  function navigate(e) {
    if (e.nativeEvent.isComposing || !items.length) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (items[cursor]) add(items[cursor].id);
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const next = (cursor + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    setCursor(next);
    list.current.children[next]?.scrollIntoView({ block: "nearest" });
  }
  return (
    <>
      <div className="cv-query">
        <Search size={18} />
        <input
          autoFocus
          aria-label="Поиск заметки"
          placeholder="Название, текст или метка"
          value={query}
          onKeyDown={navigate}
          onChange={(e) => {
            setQuery(e.target.value);
            setCursor(0);
            list.current.scrollTop = 0;
          }}
        />
        <Tool name="Закрыть" icon={X} onClick={close} />
      </div>
      <div className="cv-list" ref={list}>
        {items.map((n, i) => (
          <button
            key={n.id}
            data-note-id={n.id}
            className="cv-choice"
            aria-current={i === cursor}
            onMouseMove={() => setCursor(i)}
            onClick={() => add(n.id)}
          >
            <FileText size={16} />
            <span>{title(n)}</span>
            <small>{n.group}</small>
          </button>
        ))}
        {!items.length && (
          <p>{notes.length ? "Заметок не найдено" : "Пока нет заметок. На холст можно добавить текст."}</p>
        )}
      </div>
    </>
  );
}

function BoardName({ board, create, submit, close }) {
  const [name, setName] = useState(create ? "" : board.name);
  return (
    <form
      className="cv-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) submit(name.trim());
      }}
    >
      <label htmlFor="cv-name">{create ? "Новый холст" : "Переименовать холст"}</label>
      <input
        id="cv-name"
        placeholder="Название холста"
        autoFocus
        maxLength={100}
        value={name}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setName(e.target.value)}
      />
      <div>
        <button type="button" onClick={close}>
          Отмена
        </button>
        <button type="submit" className="cv-primary" disabled={!name.trim()}>
          {create ? "Создать" : "Сохранить"}
        </button>
      </div>
    </form>
  );
}

const shortcuts = [
  ["Добавить заметку", "N"],
  ["Текстовая карточка", "T или двойной щелчок"],
  ["Соединить две карточки", "L или тянуть за точку"],
  ["Открыть или изменить", "↵ или двойной щелчок"],
  ["Сдвинуть холст", "Тянуть за фон или пробел + мышь"],
  ["Масштаб", "Щипок, ⌘ + прокрутка, − / +"],
  ["Вписать всё · 100%", "F · 0"],
  ["Убрать с холста", "⌫"],
  ["Отменить · Повторить", "⌘Z · ⇧⌘Z"],
];

export function Panel({
  kind,
  show,
  close,
  doc,
  board,
  switchBoard,
  saveName,
  remove,
  notes,
  activeId,
  add,
}) {
  const box = useRef();
  useLayoutEffect(() => {
    if (!box.current.contains(document.activeElement))
      box.current.querySelector("button[aria-current=true],button")?.focus();
  }, [kind]);
  function navigate(e) {
    const arrows = kind === "boards" && ["ArrowUp", "ArrowDown"].includes(e.key);
    if (!arrows && e.key !== "Tab") return;
    e.preventDefault();
    const controls = [...box.current.querySelectorAll("button:enabled,input")];
    const index = controls.indexOf(document.activeElement);
    const step = e.shiftKey || e.key === "ArrowUp" ? -1 : 1;
    controls[(index + step + controls.length) % controls.length]?.focus();
  }
  return (
    <div
      className={"cv-shade cv-" + kind}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
          close();
        }
      }}
    >
      <section
        ref={box}
        className="cv-panel"
        role="dialog"
        aria-modal="true"
        onKeyDown={navigate}
        aria-label={
          {
            boards: "Холсты",
            search: "Добавить заметку",
            help: "Управление",
            create: "Новый холст",
            rename: "Переименовать холст",
            remove: "Удалить холст",
          }[kind]
        }
      >
        {kind === "search" && <NotePicker {...{ notes, activeId, add, close }} />}
        {kind === "boards" && (
          <>
            <div className="cv-list">
              {doc.boards.map((b) => (
                <button
                  className="cv-choice"
                  key={b.id}
                  aria-current={b === board}
                  onClick={() => switchBoard(b.id)}
                >
                  <Layers size={15} />
                  <span>{b.name}</span>
                  {b === board && <Check size={16} />}
                </button>
              ))}
            </div>
            <div className="cv-menu">
              <button className="cv-choice" onClick={() => show("create")}>
                <Plus size={16} />
                Новый холст
              </button>
              <button className="cv-choice" onClick={() => show("rename")}>
                <Pencil size={15} />
                Переименовать холст
              </button>
              {doc.boards.length > 1 && (
                <button className="cv-choice" onClick={() => show("remove")}>
                  <Trash2 size={15} />
                  Удалить холст
                </button>
              )}
            </div>
          </>
        )}
        {(kind === "create" || kind === "rename") && (
          <BoardName {...{ board, close }} create={kind === "create"} submit={saveName} />
        )}
        {kind === "remove" && (
          <div className="cv-form">
            <strong>Удалить холст «{board.name}»?</strong>
            <p>Карточки и стрелки исчезнут. Заметки останутся в папках.</p>
            <div>
              <button onClick={close}>Отмена</button>
              <button className="cv-danger" onClick={remove}>
                Удалить
              </button>
            </div>
          </div>
        )}
        {kind === "help" && (
          <>
            <div className="cv-query">
              Управление холстом
              <Tool name="Закрыть" icon={X} onClick={close} />
            </div>
            <div className="cv-guide">
              {shortcuts.map(([action, key]) => (
                <div key={action}>
                  <span>{action}</span>
                  <kbd>{key}</kbd>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
