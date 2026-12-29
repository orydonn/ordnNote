import React, { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Eye, EyeOff, FileInput, Pin, Plus, SquareFunction, X } from "lucide-react";
import { Button } from "../ui.jsx";
import { title } from "../model.js";
import { compile } from "./engine.js";
import { PlotCanvas } from "./PlotCanvas.jsx";
import { normalizeView, numberText } from "./PlotGeometry.js";

const colors = [
  ["#78baff", "Голубой"],
  ["#ffac80", "Персиковый"],
  ["#70d6b1", "Мятный"],
  ["#bb9dff", "Сиреневый"],
  ["#f88ca8", "Розовый"],
  ["#efd071", "Жёлтый"],
  ["#6ed3e8", "Бирюзовый"],
  ["#c2df84", "Салатовый"],
];
const initial = ["2sin(x)", "x^2 / 4 - 3.25", "1.5 - 0.5x"].map((text, i) => ({ id: "curve-" + i, text }));
const examples = [
  "sin(x)",
  "cos(x)",
  "tan(x)",
  "atan(x)",
  "x^2",
  "x^3",
  "sqrt(x)",
  "abs(x)",
  "1 / x",
  "ln(x)",
  "exp(x)",
  "sin(x) / x",
];

function expressionsOf(source) {
  // Keep the compiled curves when pinning a value or moving the viewport.
  if (
    Array.isArray(source) &&
    source.every(
      (line) =>
        typeof line?.id === "string" &&
        typeof line.text === "string" &&
        typeof line.visible === "boolean" &&
        colors.some(([hex]) => hex === line.color),
    )
  )
    return source;
  const valid = Array.isArray(source) ? source.filter((line) => typeof line?.text === "string") : initial;
  return valid.map(({ id, text, color, visible }, i) => ({
    id: typeof id === "string" ? id : "line-" + i,
    text,
    color: colors.some(([hex]) => hex === color) ? color : colors[i % colors.length][0],
    visible: visible !== false,
  }));
}

function calculate(line) {
  if (!line.text.trim()) return line;
  try {
    return { ...line, fn: compile(line.text) };
  } catch (e) {
    return { ...line, error: e.message };
  }
}

function Picker({ label, className, trigger, children }) {
  const id = useId();
  return (
    <>
      <button
        type="button"
        className={className}
        popoverTarget={id}
        style={{ anchorName: "--" + id }}
        title={label}
        aria-label={label}
      >
        {trigger}
      </button>
      <div
        id={id}
        role="group"
        aria-label={label}
        className={"plot-picker " + className + "-options"}
        style={{ positionAnchor: "--" + id }}
        popover="auto"
        onClick={(event) => {
          if (event.target.closest("button")) event.currentTarget.hidePopover();
        }}
      >
        {children}
      </div>
    </>
  );
}

function Probe({ x, pinned, set }) {
  const [draft, edit] = useState(null);
  const number = Number(draft?.trim().replace(",", "."));
  const valid = !!draft?.trim() && Number.isFinite(number);
  return (
    <div className="plot-probe">
      <label>
        <span>x =</span>
        <input
          aria-label="Значение x"
          title={"x = " + x + ". Введите число, чтобы закрепить точку"}
          inputMode="decimal"
          aria-invalid={draft !== null && !valid}
          value={draft ?? numberText(x)}
          onFocus={(event) => event.target.select()}
          onChange={(event) => edit(event.target.value)}
          onBlur={() => {
            if (valid) set(number);
            edit(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (valid || draft === null)) event.currentTarget.blur();
            if (event.key === "Escape") edit(null);
          }}
        />
      </label>
      <Button
        name={pinned ? "Следовать за курсором" : "Закрепить точку"}
        aria-pressed={pinned}
        run={() => set(pinned ? null : x)}
      >
        <Pin size={14} fill={pinned ? "currentColor" : "none"} />
      </Button>
    </div>
  );
}

function Formula({ line, index, probe, edit, remove, add }) {
  const { text, fn, color, visible, error } = line;
  const errorId = useId();
  const y = fn && visible ? fn(probe) : null;
  const prefixed = /^\s*(?:y|f\s*\(\s*x\s*\))\s*=/i.test(text);
  return (
    <div className="plot-formula" style={{ "--curve": color }} data-visible={visible}>
      <Picker label={"Цвет графика " + index} className="plot-swatch" trigger={<i />}>
        {colors.map(([hex, name]) => (
          <button
            key={hex}
            type="button"
            style={{ background: hex }}
            title={name}
            aria-label={name}
            aria-pressed={color === hex}
            onClick={() => edit({ color: hex })}
          >
            {hex === color && <Check size={15} />}
          </button>
        ))}
      </Picker>
      <label className="plot-expression">
        {!prefixed && <span>y =</span>}
        <input
          aria-label={"Функция " + index}
          placeholder="Введите функцию"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          value={text}
          onChange={(event) => edit({ text: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === "Enter" && fn && !event.nativeEvent.isComposing) add("");
          }}
        />
      </label>
      <output title={y !== null && Number.isFinite(y) ? String(y) : undefined}>{numberText(y)}</output>
      <Button
        icon={visible ? Eye : EyeOff}
        size={16}
        name={(visible ? "Скрыть график " : "Показать график ") + index}
        aria-pressed={visible}
        run={() => edit({ visible: !visible })}
      />
      <Button icon={X} size={15} name={"Удалить функцию " + index} run={remove} />
      {error && (
        <span className="plot-error" id={errorId}>
          {error}
        </span>
      )}
    </div>
  );
}

export function Plots({ notes = [], activeId, value, onChange, insertPlot, updating }) {
  const expressions = useMemo(() => expressionsOf(value?.expressions), [value?.expressions]);
  const lines = useMemo(() => expressions.map(calculate), [expressions]);
  const { x, y, zoom } = value?.view || {};
  const view = useMemo(() => normalizeView({ x, y, zoom }), [x, y, zoom]);
  const pinned = Number.isFinite(value?.pinned);
  const grid = value?.grid !== false;
  const [cursor, track] = useState(() => view.x + 2 / view.zoom);
  const probe = pinned ? value.pinned : cursor;
  const list = useRef(null);
  const focusNext = useRef(null);

  function change(patch) {
    if (patch.view && patch.view.x === view.x && patch.view.y === view.y && patch.view.zoom === view.zoom)
      return;
    onChange({ expressions, view, grid, pinned: pinned ? probe : null, ...patch });
  }
  function edit(id, patch) {
    change({ expressions: expressions.map((line) => (line.id === id ? { ...line, ...patch } : line)) });
  }
  function add(text) {
    const empty = expressions.findIndex((line) => !line.text.trim());
    if (empty !== -1) {
      focusNext.current = empty;
      edit(expressions[empty].id, { text, visible: true });
    } else {
      focusNext.current = expressions.length;
      const color =
        colors.find(([hex]) => expressions.every((e) => e.color !== hex)) ||
        colors[expressions.length % colors.length];
      change({
        expressions: [...expressions, { id: crypto.randomUUID(), text, visible: true, color: color[0] }],
      });
    }
  }
  useLayoutEffect(() => {
    if (focusNext.current === null) return;
    const input = list.current.querySelectorAll("input")[focusNext.current];
    focusNext.current = null;
    input?.focus();
    input?.select();
  }, [expressions]);

  const selected = useMemo(
    () => lines.filter((line) => line.visible && line.fn).map((line) => line.text.trim()),
    [lines],
  );
  const destination = useMemo(() => {
    const note = notes.find((item) => item.id === activeId);
    return typeof note?.text === "string"
      ? "Вставить график в «" + title(note) + "»"
      : "Создать заметку с графиком";
  }, [notes, activeId]);
  return (
    <section className="plots" aria-label="Графический калькулятор">
      <PlotCanvas
        lines={lines}
        view={view}
        grid={grid}
        probe={probe}
        pinned={pinned}
        change={change}
        track={track}
      />
      <div className="plot-bar">
        <button type="button" className="plot-add" onClick={() => add("")} aria-label="Добавить функцию">
          <Plus size={17} />
          Функция
        </button>
        <Picker
          label="Примеры функций"
          className="plot-examples"
          trigger={
            <>
              <SquareFunction size={16} />
              Примеры
              <ChevronDown size={13} />
            </>
          }
        >
          {examples.map((text) => (
            <button type="button" key={text} onClick={() => add(text)}>
              {text}
            </button>
          ))}
        </Picker>
        <Probe
          x={probe}
          pinned={pinned}
          set={(x) => {
            track(x ?? probe);
            change({ pinned: x });
          }}
        />
        <button
          type="button"
          className="plot-insert"
          title={
            selected.length > 12
              ? "Оставьте до 12 видимых функций"
              : updating
                ? "Обновить график в заметке"
                : destination
          }
          aria-label={updating ? "Обновить график" : "Вставить в заметку"}
          disabled={!selected.length || selected.length > 12 || !insertPlot}
          onClick={() => insertPlot(selected)}
        >
          <FileInput size={15} />
          <span>
            {updating ? "Обновить" : "Вставить"}
            <span>{updating ? " график" : " в заметку"}</span>
          </span>
        </button>
      </div>
      <div className="plot-lines scroll" ref={list}>
        {lines.map((line, i) => (
          <Formula
            key={line.id}
            index={i + 1}
            line={line}
            probe={probe}
            edit={(patch) => edit(line.id, patch)}
            remove={() => change({ expressions: expressions.filter((item) => item.id !== line.id) })}
            add={add}
          />
        ))}
      </div>
    </section>
  );
}
