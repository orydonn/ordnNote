import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronsUpDown,
  FileText,
  Plus,
  Square,
  SquareCheck,
} from "lucide-react";
import { statuses } from "./markdown.js";
import { StatusIcon } from "./TaskPopup.jsx";

const dragType = "application/x-ordnnote-task";
const localFields = { text: "Задача", status: "Статус" };
const allFields = { ...localFields, source: "Заметка" };
const collator = new Intl.Collator("ru", { numeric: true, sensitivity: "base" });
const order = Object.keys(statuses);

function Item({ task, table, actions, index }) {
  const { status, source, note } = task;
  const name = task.text || "Без названия";
  const label = statuses[status];
  const statusButton = (
    <button
      className="task-status"
      aria-label={"Статус задачи «" + name + "» — " + label}
      aria-haspopup="menu"
      title={label + " · Изменить статус"}
      onClick={(e) => actions.show({ kind: "status", anchor: e.currentTarget, task })}
    >
      <StatusIcon status={status} size={table ? 14 : 17} />
      {table && (
        <>
          {label}
          <ChevronDown size={12} />
        </>
      )}
    </button>
  );
  const titleButton = (
    <button className="task-title" title={name} onClick={(e) => actions.edit(e.currentTarget, task)}>
      <span>{name}</span>
    </button>
  );
  const sourceButton = !actions.local && (
    <button
      className="task-source"
      onClick={() => actions.openNote(note.id)}
      title={"Открыть заметку «" + source + "»" + (note.group ? " · " + note.group : "")}
    >
      <FileText size={table ? 15 : 13} />
      <span>{source}</span>
    </button>
  );
  if (table) {
    const done = status === "done";
    const Icon = done ? SquareCheck : Square;
    return (
      <div
        role="row"
        aria-rowindex={index + 2}
        className="task-row"
        data-status={status}
        data-task-id={task.key}
      >
        <div role="cell">
          <button
            role="checkbox"
            className="task-check"
            aria-checked={done}
            aria-label={(done ? "Снять отметку" : "Завершить задачу") + " «" + name + "»"}
            onClick={() => actions.changeStatus(task, done ? "todo" : "done")}
          >
            <Icon size={17} />
          </button>
          {titleButton}
        </div>
        <div role="cell">{statusButton}</div>
        {sourceButton && <div role="cell">{sourceButton}</div>}
      </div>
    );
  }
  return (
    <article
      className="task-card"
      data-status={status}
      data-task-id={task.key}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData(dragType, task.key);
        actions.drag.current = task;
      }}
      onDragEnd={() => {
        actions.drag.current = null;
      }}
    >
      {statusButton}
      {titleButton}
      {sourceButton}
    </article>
  );
}

// Cards have room for two title lines (three on narrow boards). Keep a small
// overscan on both sides so even a very long list has a bounded DOM.
function TaskList({ tasks, actions, table = false }) {
  const box = useRef(null);
  const [offset, setOffset] = useState(0);
  const [{ width, height }, setSize] = useState({ width: 250, height: 800 });
  const cardStep = (width < 217 ? 110 : 92) - (actions.local ? 20 : 0);
  const step = table ? 44 : cardStep;
  const lastStep = useRef(step);
  const { reveal, scope } = actions;
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    // Keep the same task at the top when resizing or collapsing the sidebar.
    if (step === lastStep.current) return;
    box.current.scrollTop = (offset * step) / lastStep.current;
    lastStep.current = step;
    setOffset(box.current.scrollTop);
  }, [step]);
  useLayoutEffect(() => {
    box.current.scrollTop = 0;
    setOffset(0);
  }, [scope]);
  useLayoutEffect(() => {
    if (!reveal) return;
    const index = tasks.findIndex((t) => t.key === reveal);
    if (index < 0) return;
    const el = box.current;
    const y = index * step;
    if (y < el.scrollTop || y + step > el.scrollTop + el.clientHeight) {
      el.scrollTop = y - (el.clientHeight - step) / 2;
      setOffset(el.scrollTop);
    }
  }, [reveal]);
  const start = Math.max(0, Math.min(tasks.length - 1, Math.floor(offset / step)) - 6);
  const end = start + Math.ceil(height / step) + 13;
  return (
    <div
      className="task-list"
      ref={box}
      role={table ? "rowgroup" : undefined}
      onScroll={(e) => setOffset(e.currentTarget.scrollTop)}
      style={{ "--task-step": step + "px" }}
    >
      <div style={{ height: tasks.length * step, paddingTop: start * step }}>
        {tasks.slice(start, end).map((task, i) => (
          <Item key={task.key} task={task} actions={actions} table={table} index={start + i} />
        ))}
      </div>
    </div>
  );
}

function Column({ status, tasks, actions }) {
  const [over, setOver] = useState(false);
  const name = statuses[status];
  const add = (e) => actions.create(e.currentTarget, status);
  return (
    <section
      className={"task-column" + (over ? " is-over" : "")}
      data-status={status}
      aria-label={name}
      onDragOver={(e) => {
        if (!actions.drag.current || !e.dataTransfer.types.includes(dragType)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOver(false);
      }}
      onDrop={(e) => {
        setOver(false);
        const task = actions.drag.current;
        if (!task || task.key !== e.dataTransfer.getData(dragType)) return;
        e.preventDefault();
        actions.drag.current = null;
        actions.changeStatus(task, status);
      }}
    >
      <div className="task-column-head">
        <h3>
          <StatusIcon status={status} size={14} />
          {name}
        </h3>
        <span>{tasks.length}</span>
        <button
          className="task-icon"
          onClick={add}
          aria-label={"Добавить задачу в «" + name + "»"}
          title={"Добавить задачу в «" + name + "»"}
        >
          <Plus size={17} />
        </button>
      </div>
      {!tasks.length && (
        <button className="task-placeholder" onClick={add}>
          <Plus size={15} />
          Добавить задачу
        </button>
      )}
      <TaskList tasks={tasks} actions={actions} />
    </section>
  );
}

export function Board({ tasks, actions }) {
  const groups = useMemo(() => Object.groupBy(tasks, (task) => task.status), [tasks]);
  return (
    <div className="tasks-board">
      {order.map((status) => (
        <Column key={status} status={status} actions={actions} tasks={groups[status] ?? []} />
      ))}
    </div>
  );
}

export function Table({ tasks, actions, sort, setSort }) {
  const fields = actions.local ? localFields : allFields;
  const field = sort?.field;
  const desc = sort?.desc === true;
  const list = useMemo(
    () =>
      Object.hasOwn(fields, field)
        ? [...tasks].sort((a, b) => {
            const diff =
              field === "status"
                ? order.indexOf(a.status) - order.indexOf(b.status)
                : collator.compare(a[field], b[field]);
            return desc ? -diff : diff;
          })
        : tasks,
    [tasks, fields, field, desc],
  );
  return (
    <div className="tasks-table" role="table" aria-label="Задачи" aria-rowcount={list.length + 1}>
      <div className="task-row task-table-head" role="row">
        {Object.entries(fields).map(([id, name]) => {
          const selected = id === field;
          const Icon = !selected ? ChevronsUpDown : desc ? ArrowDown : ArrowUp;
          return (
            <div
              role="columnheader"
              key={id}
              aria-sort={!selected ? "none" : desc ? "descending" : "ascending"}
            >
              <button onClick={() => setSort(selected && desc ? null : { field: id, desc: selected })}>
                {name}
                <Icon size={13} />
              </button>
            </div>
          );
        })}
      </div>
      <TaskList tasks={list} actions={actions} table />
    </div>
  );
}
