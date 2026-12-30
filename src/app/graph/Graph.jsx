import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CircleHelp,
  Crosshair,
  FileText,
  Link2,
  Minus,
  Orbit,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Scan,
  Search,
  Settings2,
  X,
} from "lucide-react";
import { Button } from "../ui.jsx";
import { excerpt } from "../canvas/board.js";
import { buildGraph, findNodes } from "./index.js";
import { options, defaults } from "./layout.js";
import { planConnection } from "./connect.js";
import { Surface } from "./Surface.jsx";

function plural(n, one, few, many) {
  if (n % 100 >= 11 && n % 100 <= 14) return many;
  return n % 10 === 1 ? one : n % 10 >= 2 && n % 10 <= 4 ? few : many;
}

function SearchBox({ input, query, change, results, choose }) {
  const [index, highlight] = useState(0);
  const items = results?.slice(0, 7) ?? [];
  const cursor = index < items.length ? index : 0;
  function edit(value) {
    highlight(0);
    change(value);
  }
  function keyDown(e) {
    if (e.key === "Escape") {
      edit("");
      input.current.blur();
    }
    if (!items.length) return;
    if (e.key === "Enter") choose(items[cursor]);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      highlight((cursor + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length);
    }
  }
  return (
    <div
      className="graph-search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) edit("");
      }}
    >
      <Search size={16} />
      <input
        ref={input}
        placeholder="Найти заметку"
        aria-label="Поиск по графу"
        autoComplete="off"
        value={query}
        onChange={(e) => edit(e.target.value)}
        onKeyDown={keyDown}
      />
      {!query && <kbd>/</kbd>}
      {query && (
        <button
          aria-label="Очистить поиск"
          onClick={() => {
            edit("");
            input.current.focus();
          }}
        >
          <X size={15} />
        </button>
      )}
      {results && (
        <div className="graph-results">
          {items.map((node, i) => (
            <button
              type="button"
              key={node.id}
              data-id={node.id}
              title={node.group + "/" + node.name}
              aria-current={cursor === i}
              onMouseEnter={() => highlight(i)}
              onClick={() => choose(node)}
            >
              <FileText size={14} />
              <span className="clip">{node.name}</span>
              <small className="clip">{node.group}</small>
            </button>
          ))}
          {!items.length && <div>Ничего не найдено</div>}
          {results.length > items.length && <div>Найдено {results.length}. Уточните запрос</div>}
        </div>
      )}
    </div>
  );
}

function Settings({ settings, change, close }) {
  return (
    <div className="graph-pop graph-settings" role="dialog" aria-label="Настройки графа">
      <strong>
        Отображение <Button name="Закрыть настройки" icon={X} size={16} run={close} />
      </strong>
      {[
        ["arrows", "Направление ссылок"],
        ["orphans", "Заметки без связей"],
      ].map(([key, title]) => (
        <label key={key}>
          {title}
          <input
            type="checkbox"
            checked={settings[key]}
            onChange={(e) => change({ [key]: e.target.checked })}
          />
        </label>
      ))}
      <hr />
      {[
        ["size", "Размер узлов", 55, 165],
        ["distance", "Длина связей", 70, 230],
        ["repel", "Отталкивание", 20, 200],
      ].map(([key, title, min, max]) => (
        <label key={key}>
          {title}
          <input
            type="range"
            min={min}
            max={max}
            step="5"
            value={settings[key]}
            onChange={(e) => change({ [key]: Number(e.target.value) })}
          />
        </label>
      ))}
      <hr />
      {settings.pins.length > 0 && (
        <button onClick={() => change({ pins: [] })}>
          <PinOff size={15} />
          Открепить все узлы
        </button>
      )}
      <button onClick={() => change({ ...defaults, pins: settings.pins })}>
        <RotateCcw size={15} />
        Сбросить настройки
      </button>
    </div>
  );
}

function Details({ node, note }) {
  const summary = excerpt(note);
  return (
    <>
      <div className="graph-folder">{node.group}</div>
      <div className="graph-title">{node.name}</div>
      {summary.text && <p>{summary.text}</p>}
      <div className="graph-meta">
        <ArrowDownLeft size={14} />
        {node.incoming.size} вход. <ArrowUpRight size={14} />
        {node.outgoing.size} исх.
      </div>
    </>
  );
}

function Guide() {
  return (
    <div className="graph-pop graph-guide" role="dialog" aria-label="Как работает граф">
      <strong>Откуда берутся связи</strong>
      <p>
        Линия соединяет заметки со ссылкой вида <code>[[Название]]</code> или <code>[текст](Файл.md)</code>.
        Чем больше заметок ссылаются на узел, тем он крупнее.
      </p>
      <hr />
      <div>
        Открыть заметку <span>Щелчок</span>
      </div>
      <div>
        Действия с узлом <span>Правый щелчок</span>
      </div>
      <div>
        Добавить ссылку <span>⇧ и перетянуть</span>
      </div>
      <div>
        Двигать карту <span>Тянуть за фон</span>
      </div>
      <div>
        Изменить масштаб <span>Колесо или ±</span>
      </div>
      <div>
        Вписать граф <span>F</span>
      </div>
    </div>
  );
}

export function Graph({ notes, activeId, openNote, value, onChange, editNote }) {
  const graph = useMemo(() => buildGraph(notes), [notes]);
  const settings = useMemo(() => options(value), [value]);
  const controller = useRef(),
    input = useRef();
  const count = settings.orphans ? graph.nodes.length : graph.nodes.filter((n) => n.neighbors.size).length;
  const [query, search] = useState("");
  const [panel, setPanel] = useState(null);
  const [peek, setPeek] = useState(null);
  const [focus, setFocus] = useState(null);
  const [linking, setLinking] = useState(null);
  const [toast, say] = useState(null);
  const [percent, setPercent] = useState(100);
  const results = useMemo(
    () => (query.trim() ? findNodes(graph, query).filter((n) => settings.orphans || n.neighbors.size) : null),
    [graph, query, settings.orphans],
  );
  const matches = useMemo(() => results && new Set(results.map((n) => n.id)), [results]);
  const lookup = (id) => graph.byId.get(id);
  const focused = lookup(focus);
  const detail = panel?.kind === "node" ? panel : panel ? null : peek;
  const item = detail && lookup(detail.id);
  const pinned = settings.pins.some((p) => p.id === item?.id);
  function change(patch) {
    onChange({ ...settings, ...patch });
  }
  function dismiss() {
    setPanel(null);
    setLinking(null);
    setFocus(null);
    setPeek(null);
    search("");
    say(null);
    controller.current?.focus();
  }
  function toggle(kind) {
    dismiss();
    if (panel?.kind !== kind) setPanel({ kind });
  }
  function connect(from, to) {
    dismiss();
    try {
      const plan = planConnection(notes, from, to);
      setPanel({ kind: "connect", from, to, plan });
    } catch (error) {
      say({ message: error.message });
    }
  }
  function commit() {
    const { from, to, plan } = panel;
    const before = notes.find((n) => n.id === from).text;
    editNote(from, plan.text);
    dismiss();
    say({ message: "Ссылка добавлена в «" + lookup(from).label + "»", from, before, after: plan.text });
  }
  function activate(id) {
    if (linking) return connect(linking, id);
    openNote(id);
  }
  function select(node) {
    if (linking) return connect(linking, node.id);
    dismiss();
    setFocus(node.id);
    controller.current.jump(node.id);
  }
  function pin(p, enabled) {
    const pins = settings.pins.filter((item) => item.id !== p.id);
    if (enabled) pins.push({ id: p.id, x: p.x, y: p.y });
    change({ pins });
    dismiss();
  }
  function keyDown(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      if (focus && !panel && !linking && !query) controller.current?.showAll();
      dismiss();
    } else if (!panel && e.code === "Slash" && e.target !== input.current && !e.metaKey && !e.altKey) {
      e.preventDefault();
      input.current?.focus();
    }
  }
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => say(null), 6000);
    return () => clearTimeout(id);
  }, [toast]);
  const events = {
    peek: setPeek,
    percent: setPercent,
    pin,
    activate,
    connect,
    dismiss,
    menu: (coords) => {
      dismiss();
      setPanel({ kind: "node", ...coords });
    },
  };
  if (!notes.length)
    return (
      <section className="graph graph-empty">
        <Orbit size={36} />
        <strong>Здесь появится граф заметок</strong>
        <span>Создай заметку и свяжи её с другой через [[Название]].</span>
      </section>
    );
  return (
    <section className="graph" aria-label="Граф заметок" onKeyDown={keyDown}>
      <Surface
        graph={graph}
        options={settings}
        activeId={activeId}
        controller={controller}
        events={events}
        matches={matches}
        focusId={panel?.id ?? linking ?? focus}
        linking={linking}
        blocked={!!panel}
      />
      {panel && (
        <div
          className="graph-shade"
          onPointerDown={dismiss}
          onContextMenu={(e) => {
            e.preventDefault();
            dismiss();
          }}
        />
      )}
      <div className="graph-top">
        <SearchBox input={input} query={query} change={search} results={results} choose={select} />
        <div className="space" />
        {activeId && (settings.orphans || lookup(activeId)?.neighbors.size > 0) && (
          <Button name="Показать текущую заметку" icon={Crosshair} run={() => select(lookup(activeId))} />
        )}
        <Button
          name="Настройки графа"
          icon={Settings2}
          aria-pressed={panel?.kind === "settings"}
          run={() => toggle("settings")}
        />
      </div>
      {panel?.kind === "settings" && <Settings settings={settings} close={dismiss} change={change} />}
      {panel?.kind === "guide" && <Guide />}
      {!count && (
        <div className="graph-zero">
          Заметок со ссылками пока нет
          <button onClick={() => change({ orphans: true })}>Показать все заметки</button>
        </div>
      )}
      {item && (
        <div
          className={"graph-pop graph-detail" + (panel ? " graph-menu" : " graph-preview")}
          role={panel ? "dialog" : "tooltip"}
          data-id={item.id}
          style={{ "--x": detail.x + "px", "--y": detail.y + "px" }}
        >
          <Details node={item} note={notes.find((n) => n.id === item.id)} />
          {panel && (
            <>
              <hr />
              <button className="graph-open" onClick={() => openNote(item.id)}>
                <FileText size={15} />
                Открыть заметку
              </button>
              <button
                onClick={() => {
                  dismiss();
                  setFocus(item.id);
                  controller.current.jump(item.id, true);
                }}
              >
                <Crosshair size={15} />
                Приблизить связи
              </button>
              <button
                onClick={() => {
                  dismiss();
                  setLinking(item.id);
                }}
              >
                <Link2 size={15} />
                Связать с…
              </button>
              <button onClick={() => controller.current.togglePin(item.id)}>
                {pinned ? <PinOff size={15} /> : <Pin size={15} />}
                {pinned ? "Открепить узел" : "Закрепить узел"}
              </button>
            </>
          )}
        </div>
      )}
      {panel?.kind === "connect" && (
        <div className="graph-pop graph-confirm" role="dialog" aria-label="Добавить ссылку">
          <strong>Связать заметки?</strong>
          <p>В конец заметки «{lookup(panel.from).label}» добавится ссылка</p>
          <code>{panel.plan.link}</code>
          <div>
            <button onClick={dismiss}>Отмена</button>
            <button autoFocus onClick={commit}>
              Добавить ссылку
            </button>
          </div>
        </div>
      )}
      {!panel && (toast || linking || focused) && (
        <div className="graph-notice" role="status">
          <span className="clip">
            {toast?.message ??
              (linking ? "Из «" + lookup(linking).label + "» — выбери вторую заметку" : focused?.label)}
          </span>
          {toast?.from && (
            <button
              onClick={() => {
                const current = notes.find((n) => n.id === toast.from);
                if (current?.text === toast.after || current?.text === toast.after.replace(/\r\n/g, "\n"))
                  editNote(toast.from, toast.before);
                dismiss();
              }}
            >
              Отменить
            </button>
          )}
          {!toast && !linking && focused && (
            <button className="graph-open" onClick={() => openNote(focus)}>
              Открыть
              <ArrowUpRight size={15} />
            </button>
          )}
          <Button
            icon={X}
            size={15}
            name="Закрыть"
            run={() => {
              dismiss();
              if (focus) controller.current.showAll();
            }}
          />
        </div>
      )}
      <div className="graph-bottom">
        <Button
          name="Как работает граф"
          icon={CircleHelp}
          aria-pressed={panel?.kind === "guide"}
          run={() => toggle("guide")}
        />
        <span className="graph-totals">
          {count} {plural(count, "заметка", "заметки", "заметок")} · {graph.edges.length}{" "}
          {plural(graph.edges.length, "связь", "связи", "связей")}
        </span>
        <div className="space" />
        <div className="graph-zoom">
          <Button name="Уменьшить" icon={Minus} size={16} run={() => controller.current.zoom(0.8)} />
          <button
            className="graph-percent"
            title="Масштаб 100%"
            onClick={() => controller.current.resetScale()}
          >
            {percent}%
          </button>
          <Button name="Увеличить" icon={Plus} size={16} run={() => controller.current.zoom(1.25)} />
          <Button
            name="Вписать граф"
            icon={Scan}
            size={16}
            run={() => {
              dismiss();
              controller.current.showAll();
            }}
          />
        </div>
      </div>
    </section>
  );
}
