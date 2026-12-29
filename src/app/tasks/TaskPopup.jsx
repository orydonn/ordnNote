import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Circle, CircleCheck, CircleDot, FileText, X } from "lucide-react";
import { sourceName, statuses } from "./markdown.js";
import { canUseTaskShortcuts } from "./shortcuts.js";

const icons = { todo: Circle, doing: CircleDot, done: CircleCheck };
export function StatusIcon({ status, size = 15 }) {
  const Icon = icons[status];
  return <Icon size={size} aria-hidden="true" />;
}

function NoteSelect({ notes, value, change, all = false, disabled = false }) {
  const options = useMemo(
    () =>
      notes.map((n) => (
        <option key={n.id} value={n.id}>
          {sourceName(n)}
          {n.group && " · " + n.group}
        </option>
      )),
    [notes],
  );
  return (
    <label className="task-field">
      Заметка
      <span className="task-select">
        <FileText size={15} />
        <select
          aria-label="Заметка"
          value={value}
          disabled={disabled || !notes.length}
          onChange={(e) => change(e.target.value)}
        >
          {all && <option value="">Все заметки</option>}
          {!all && !notes.length && <option value="">Задачи</option>}
          {options}
        </select>
        <ChevronDown size={14} />
      </span>
    </label>
  );
}

function Editor({ popup, local, notes, save, close }) {
  const { task } = popup;
  const [text, setText] = useState(task?.text ?? "");
  const [status, setStatus] = useState(popup.status);
  const [noteId, setNoteId] = useState(popup.noteId);
  const [error, setError] = useState("");
  const heading = task ? "Изменить задачу" : "Новая задача";
  function submit(e) {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      save({ text: text.trim(), status, noteId });
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <form
      className="task-editor"
      role="dialog"
      aria-modal="true"
      aria-label={heading}
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === "Enter" && canUseTaskShortcuts(e.nativeEvent, e.currentTarget)) submit(e);
      }}
    >
      <div className="task-heading">
        {heading}
        <button type="button" className="task-icon" onClick={close} aria-label="Закрыть">
          <X size={17} />
        </button>
      </div>
      <input
        className="task-name"
        aria-label="Название задачи"
        placeholder="Что нужно сделать?"
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault();
        }}
      />
      <div className="task-choices" role="group" aria-label="Статус">
        {Object.entries(statuses).map(([id, name]) => (
          <button
            type="button"
            key={id}
            data-status={id}
            aria-pressed={status === id}
            onClick={() => setStatus(id)}
          >
            <StatusIcon status={id} />
            {name}
          </button>
        ))}
      </div>
      {!local && (
        <NoteSelect notes={notes} value={noteId} change={setNoteId} disabled={task && !task.movable} />
      )}
      {!local && task && !task.movable && (
        <small>Задачу с вложенным содержимым можно перенести в редакторе.</small>
      )}
      {error && <div role="alert">{error}</div>}
      <div className="task-actions">
        <button type="button" onClick={close}>
          Отмена
        </button>
        <button className="task-primary" disabled={!text.trim()} type="submit">
          {task ? "Сохранить" : "Добавить"}
        </button>
      </div>
    </form>
  );
}

function Filter({ local, notes, filter, setFilter, close }) {
  return (
    <div className="task-filter" role="dialog" aria-label="Фильтр задач" aria-modal="true">
      <div className="task-heading">
        Фильтр
        <button className="task-icon" onClick={close} aria-label="Закрыть">
          <X size={16} />
        </button>
      </div>
      {!local && (
        <NoteSelect
          notes={notes}
          value={filter.noteId}
          change={(noteId) => setFilter({ ...filter, noteId })}
          all
        />
      )}
      <label className="task-field">
        Статус
        <span className="task-select">
          <select
            aria-label="Статус"
            value={filter.status}
            onChange={(e) => setFilter({ ...filter, status: e.target.value })}
          >
            <option value="">Все статусы</option>
            <option value="open">Незавершённые</option>
            {Object.entries(statuses).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <ChevronDown size={14} />
        </span>
      </label>
      <div className="task-actions">
        <button onClick={() => setFilter({ noteId: "", status: "" })}>Сбросить</button>
        <button className="task-primary" onClick={close}>
          Готово
        </button>
      </div>
    </div>
  );
}

function StatusMenu({ task, changeStatus }) {
  return (
    <div role="menu" aria-label="Статус задачи" className="task-menu">
      {Object.entries(statuses).map(([id, name]) => (
        <button
          key={id}
          role="menuitemradio"
          data-status={id}
          aria-checked={task.status === id}
          autoFocus={task.status === id}
          onClick={() => changeStatus(task, id)}
        >
          <StatusIcon status={id} size={16} />
          {name}
          {task.status === id && <Check size={15} />}
        </button>
      ))}
    </div>
  );
}

export function TaskPopup({ popup, close, ...props }) {
  const layer = useRef(null);
  const { kind, anchor } = popup;
  useLayoutEffect(() => {
    const root = layer.current,
      panel = root.firstElementChild;
    if (!root.contains(document.activeElement)) panel.querySelector("button")?.focus();
    if (kind === "editor") return;
    function place() {
      const area = root.getBoundingClientRect();
      const bounds = anchor.getBoundingClientRect();
      const scale = root.offsetWidth / area.width;
      const x = (bounds.left - area.left) * scale,
        y = (bounds.bottom - area.top) * scale + 5;
      const above = (bounds.top - area.top) * scale - panel.offsetHeight - 5;
      panel.style.left = Math.max(6, Math.min(x, root.offsetWidth - panel.offsetWidth - 6)) + "px";
      panel.style.top = Math.max(6, y + panel.offsetHeight <= root.offsetHeight - 6 ? y : above) + "px";
    }
    const observer = new ResizeObserver(place);
    observer.observe(root);
    observer.observe(panel);
    place();
    return () => observer.disconnect();
  }, [popup]);

  function navigate(e) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    const arrow = kind === "status" && ["ArrowUp", "ArrowDown"].includes(e.key);
    if (!arrow && e.key !== "Tab") return;
    e.preventDefault();
    const items = [...layer.current.querySelectorAll("button:enabled,input:enabled,select:enabled")];
    const direction = e.shiftKey || e.key === "ArrowUp" ? -1 : 1;
    items[(items.indexOf(document.activeElement) + items.length + direction) % items.length]?.focus();
  }

  return (
    <div
      className={"task-layer" + (kind === "editor" ? " task-modal" : "")}
      ref={layer}
      onKeyDown={navigate}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      {kind === "editor" && <Editor {...props} popup={popup} close={close} />}
      {kind === "filter" && <Filter {...props} close={close} />}
      {kind === "status" && <StatusMenu task={popup.task} changeStatus={props.changeStatus} />}
    </div>
  );
}
