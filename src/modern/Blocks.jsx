import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, GripVertical, Heading2, Lightbulb, List, Plus, SquareCheck, Type } from "lucide-react";

const types = [
  ["text", "", "Текст", Type],
  ["heading", "## ", "Заголовок", Heading2],
  ["task", "- [ ] ", "Задача", SquareCheck],
  ["bullet", "- ", "Список", List],
  ["callout", "> ", "Выноска", Lightbulb],
];

function parse(line) {
  const match = line.match(/^(## |- \[[xX ]\] |- |> )/);
  const prefix = match?.[0] ?? "";
  const done = /\[x\]/i.test(prefix);
  const kind = done ? "task" : types.find(([, mark]) => prefix === mark)[0];
  return { prefix, kind, done, text: line.slice(prefix.length) };
}

function selection(node) {
  const sel = window.getSelection();
  if (!sel.rangeCount || !node.contains(sel.anchorNode)) return [0, 0];
  const range = sel.getRangeAt(0);
  const left = range.cloneRange();
  left.selectNodeContents(node);
  left.setEnd(range.startContainer, range.startOffset);
  return [left.toString().length, left.toString().length + range.toString().length];
}

export function Blocks({ value, onChange, mini = false, compact = false, highlight }) {
  const rows = value.split("\n");
  const parsed = rows.map(parse);
  const root = useRef(null);
  const fields = useRef([]);
  const caret = useRef(null);
  const drag = useRef(null);
  const [drop, setDrop] = useState(null);
  const [menu, setMenu] = useState(null);

  function focus(index, offset = Infinity) {
    const node = fields.current[index];
    if (!node) return;
    node.focus({ preventScroll: true });
    const text = node.firstChild;
    window.getSelection().collapse(text ?? node, Math.min(offset, text?.length || 0));
    node.scrollIntoView({ block: "nearest" });
  }

  // Preserve the text node and native selection during ordinary input.
  useLayoutEffect(() => {
    if (mini) return;
    parsed.forEach(({ text }, i) => {
      const field = fields.current[i];
      if (field.textContent !== text || (!text && field.childNodes.length)) field.textContent = text;
    });
    if (caret.current) focus(...caret.current);
    caret.current = null;
  });

  useEffect(() => {
    if (!menu) return;
    const dismiss = (e) => {
      if (!root.current?.querySelector(".mb-menu")?.contains(e.target)) setMenu(null);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [menu]);

  function replace(index, count, lines, target, remap) {
    const next = [...rows];
    next.splice(index, count, ...lines);
    const result = next.join("\n");
    if (result !== value) {
      caret.current = target;
      // Keep margin notes attached to the same block through insertions, merges and moves.
      onChange(
        result,
        remap ??
          ((line) => {
            if (line < index) return line;
            if (line < index + count) return index;
            return line + lines.length - count;
          }),
      );
    } else if (target) {
      focus(...target);
    }
    setMenu(null);
  }

  function move(from, to) {
    if (to < 0 || to >= rows.length || from === to) return;
    const next = [...rows];
    next.splice(to, 0, ...next.splice(from, 1));
    replace(0, rows.length, next, [to], (line) => {
      if (line === from) return to;
      if (from < to && line > from && line <= to) return line - 1;
      if (from > to && line < from && line >= to) return line + 1;
      return line;
    });
  }

  function startDrag(e, index) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { from: index, y: e.clientY };
  }
  function dragOver(e) {
    const state = drag.current;
    if (!state || (state.edge === undefined && Math.abs(state.y - e.clientY) < 3)) return;
    const at = [...root.current.children].findIndex((node) => {
      const rect = node.getBoundingClientRect();
      return e.clientY < rect.top + rect.height / 2;
    });
    state.edge = at < 0 ? rows.length : at;
    setDrop({ from: state.from, edge: state.edge });
  }
  function stopDrag() {
    drag.current = null;
    setDrop(null);
  }
  function release() {
    const state = drag.current;
    stopDrag();
    if (!state) return;
    const { edge, from } = state;
    if (edge === undefined) open(from);
    else move(from, edge > from ? edge - 1 : edge);
  }

  function open(index, insert = false) {
    const node = fields.current[index];
    if (document.activeElement !== node) focus(index);
    const rect = node.getBoundingClientRect();
    const scale = rect.height / node.offsetHeight;
    const frame = node.closest(".window") ?? root.current;
    let { top, bottom } = frame.getBoundingClientRect();
    for (let parent = node.parentElement; parent && parent !== frame; parent = parent.parentElement) {
      if (getComputedStyle(parent).overflowY !== "visible") {
        const bounds = parent.getBoundingClientRect();
        top = Math.max(top, bounds.top);
        bottom = Math.min(bottom, bounds.bottom);
      }
    }
    const roomAbove = (rect.top - top) / scale,
      roomBelow = (bottom - rect.bottom) / scale;
    const above = roomBelow < 198 && roomAbove > roomBelow;
    const maxHeight = Math.max(90, (above ? roomAbove : roomBelow) - 8);
    setMenu({ index, insert, above, cursor: 0, maxHeight });
  }

  useLayoutEffect(() => {
    if (menu) root.current.querySelector(".mb-selected")?.scrollIntoView({ block: "nearest" });
  }, [menu]);

  function choose(type) {
    const { index, insert } = menu;
    const block = parsed[index];
    const mark = type[0] === block.kind && !insert ? block.prefix : type[1];
    if (insert) replace(index + 1, 0, [mark], [index + 1, 0]);
    else replace(index, 1, [mark + block.text], [index]);
  }

  function keydown(e, i) {
    if (e.nativeEvent.isComposing) return;
    const { key } = e;
    if (menu) {
      if (["Escape", "Enter", "ArrowUp", "ArrowDown"].includes(key)) {
        e.preventDefault();
        if (key === "Escape") setMenu(null);
        else if (key === "Enter") choose(types[menu.cursor]);
        else
          setMenu({
            ...menu,
            cursor: (menu.cursor + (key === "ArrowDown" ? 1 : -1) + types.length) % types.length,
          });
        return;
      }
      setMenu(null);
    }
    const { prefix, kind, text } = parsed[i];
    const [a, b] = selection(e.currentTarget);
    const direction = key === "ArrowUp" ? -1 : key === "ArrowDown" ? 1 : 0;
    if (direction && e.altKey) {
      e.preventDefault();
      move(i, i + direction);
    } else if (direction && a === b && !e.shiftKey && (direction === 1 ? a === text.length : !a)) {
      e.preventDefault();
      focus(i + direction, direction === 1 ? 0 : Infinity);
    } else if (
      key === "/" &&
      (!a || /\s/.test(text[a - 1])) &&
      !menu &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey
    ) {
      e.preventDefault();
      open(i);
    } else if (key === "Enter") {
      e.preventDefault();
      if (prefix && !text) replace(i, 1, [""], [i, 0]);
      else {
        const next = kind === "task" ? "- [ ] " : kind === "bullet" ? "- " : "";
        replace(i, 1, [prefix + text.slice(0, a), next + text.slice(b)], [i + 1, 0]);
      }
    } else if (key === "Backspace" && a === 0 && b === 0) {
      e.preventDefault();
      if (prefix) replace(i, 1, [text], [i, 0]);
      else if (i) replace(i - 1, 2, [rows[i - 1] + text], [i - 1, parsed[i - 1].text.length]);
    }
  }

  function paste(e, i) {
    const plain = e.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
    if (!plain.includes("\n")) return;
    e.preventDefault();
    const [a, b] = selection(e.currentTarget);
    const lines = plain.split("\n");
    const last = lines.length - 1,
      offset = parse(lines[last]).text.length;
    const { prefix, text } = parsed[i];
    lines[0] = prefix + text.slice(0, a) + lines[0];
    lines[last] += text.slice(b);
    replace(i, 1, lines, [i + last, offset]);
  }

  return (
    <div ref={root} className={"mb-blocks" + (compact ? " mb-compact" : "")}>
      {parsed.map(({ prefix, kind, done, text }, i) => {
        const show = menu?.index === i;
        const edge =
          drop?.edge === i
            ? "before"
            : i === rows.length - 1 && drop?.edge === rows.length
              ? "after"
              : undefined;
        const placeholder =
          kind === "heading" ? "Заголовок" : kind === "task" ? "Задача" : "Введите текст или «/»";
        return (
          <div
            key={i}
            data-kind={kind}
            data-drop={edge}
            className={
              "mb-row" +
              (highlight === i ? " highlight" : "") +
              (show ? " mb-open" : "") +
              (drop?.from === i ? " mb-moving" : "")
            }
          >
            {!mini && (
              <div className="mb-tools">
                <button
                  type="button"
                  className="mb-add"
                  aria-label="Добавить блок ниже"
                  title="Добавить блок ниже"
                  onClick={() => open(i, true)}
                >
                  <Plus size={16} />
                </button>
                <button
                  type="button"
                  className="mb-grip"
                  aria-label="Изменить тип или переместить блок"
                  title="Изменить тип или перетащить блок"
                  onPointerDown={(e) => startDrag(e, i)}
                  onPointerMove={dragOver}
                  onPointerCancel={stopDrag}
                  onPointerUp={release}
                  onClick={(e) => {
                    if (!e.detail) open(i);
                  }}
                >
                  <GripVertical size={16} />
                </button>
              </div>
            )}
            {kind === "task" && (
              <button
                type="button"
                aria-label={text || "Задача"}
                role="checkbox"
                className="mb-check"
                aria-checked={done}
                onClick={mini ? undefined : () => replace(i, 1, [(done ? "- [ ] " : "- [x] ") + text])}
              >
                {done && <Check size={14} strokeWidth={3} />}
              </button>
            )}
            {kind === "bullet" && <i className="mb-dot" />}
            {kind === "callout" && <Lightbulb size={19} className="mb-light" />}
            {mini ? (
              <span className="mb-text">{text}</span>
            ) : (
              <div
                ref={(node) => {
                  fields.current[i] = node;
                }}
                role="textbox"
                aria-label={kind === "heading" ? "Подзаголовок" : "Текст блока"}
                contentEditable="plaintext-only"
                suppressContentEditableWarning
                data-placeholder={placeholder}
                className="mb-text"
                spellCheck={false}
                onPaste={(e) => paste(e, i)}
                onKeyDown={(e) => keydown(e, i)}
                onInput={(e) => {
                  const line = prefix + e.currentTarget.textContent;
                  replace(i, 1, [line], parse(line).prefix !== prefix ? [i, 0] : undefined);
                }}
              />
            )}
            {show && (
              <div
                className={"mb-menu" + (menu.above ? " mb-above" : "")}
                style={{ maxHeight: menu.maxHeight }}
                role="menu"
                aria-label={menu.insert ? "Добавить блок" : "Тип блока"}
                onMouseDown={(e) => e.preventDefault()}
              >
                {types.map((type, j) => {
                  const [key, , name, Icon] = type;
                  return (
                    <button
                      type="button"
                      key={key}
                      role="menuitem"
                      className={j === menu.cursor ? "mb-selected" : ""}
                      onMouseEnter={() => setMenu({ ...menu, cursor: j })}
                      onClick={() => choose(type)}
                    >
                      <Icon size={17} />
                      {name}
                      {!menu.insert && kind === key && <Check size={15} />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
