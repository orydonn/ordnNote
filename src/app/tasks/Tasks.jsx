import React, { useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Kanban, ListChecks, ListFilter, Plus, Search, SearchX, Table2, X } from "lucide-react";
import { appendTask, readTasks, removeTask, rewriteTask, sourceName, statuses } from "./markdown.js";
import { Board, Table } from "./TaskList.jsx";
import { TaskPopup } from "./TaskPopup.jsx";

const noFilter = { noteId: "", status: "" };
const views = [
  ["board", Kanban, "Доска"],
  ["table", Table2, "Таблица"],
];
const normalize = (text) => text.toLowerCase().replaceAll("ё", "е");

function matches(task, filter, words) {
  if (filter.noteId && filter.noteId !== task.note.id) return false;
  if (filter.status === "open" ? task.status === "done" : filter.status && filter.status !== task.status)
    return false;
  if (!words.length) return true;
  const haystack = normalize([task.text, task.source, task.note.group].join(" "));
  return words.every((word) => haystack.includes(word));
}

export function Tasks({ notes, activeId, openNote, value, onChange, editNote, addNote }) {
  const view = value?.view === "table" ? "table" : "board";
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(noFilter);
  const [popup, show] = useState(null);
  const [pending, setPending] = useState(null);
  const search = useRef(null),
    drag = useRef(null),
    add = useRef(null);
  const searchText = normalize(query.trim());
  const term = useDeferredValue(searchText);
  // The host may publish note edits one frame after the dialog closes.
  const reveal = pending && !notes.includes(pending.before) && term === searchText ? pending.key : null;
  useEffect(() => {
    if (reveal) setPending(null);
  }, [reveal]);
  const all = useMemo(() => notes.flatMap(readTasks), [notes]);
  const tasks = useMemo(() => {
    const words = term ? term.split(/\s+/) : [];
    return all.filter((task) => matches(task, filter, words));
  }, [all, term, filter]);
  const filtered = !!(filter.noteId || filter.status);
  const preferred =
    notes.find((n) => n.id === filter.noteId) ?? notes.find((n) => n.id === activeId) ?? notes[0];
  const defaultStatus = Object.hasOwn(statuses, filter.status) ? filter.status : "todo";
  const prefs = (patch) => onChange({ ...value, ...patch });
  function reset() {
    setFilter(noFilter);
    setQuery("");
  }
  function close() {
    popup?.anchor.focus({ preventScroll: true });
    show(null);
  }
  function changeStatus(task, status) {
    close();
    if (task.status === status || !notes.includes(task.note)) return;
    editNote(task.note.id, rewriteTask(task, { status }));
    setPending({ key: task.key, before: task.note });
  }
  function create(anchor, status = defaultStatus) {
    show({ kind: "editor", anchor, status, noteId: preferred?.id ?? "" });
  }
  function save(draft) {
    const { task } = popup;
    const dest = notes.find((n) => n.id === draft.noteId);
    if ((task && !notes.includes(task.note)) || (!dest && notes.length))
      throw new Error("Заметка изменилась. Откройте задачу заново.");
    let key;
    if (task && task.note.id === dest.id) {
      key = task.key;
      const next = rewriteTask(task, draft);
      if (next === dest.text) return close();
      editNote(dest.id, next);
    } else {
      const next = appendTask(dest?.text ?? "", draft);
      const original = task && removeTask(task);
      const id = dest ? dest.id : addNote(next);
      if (dest) editNote(id, next);
      if (task) editNote(task.note.id, original);
      key = id + ":" + (dest ? readTasks(dest).length : 0);
    }
    // A task added from a filtered view should be visible immediately.
    if (
      !dest ||
      !matches({ ...draft, note: dest, source: sourceName(dest) }, filter, searchText.split(/\s+/))
    )
      reset();
    setPending({ key, before: dest });
    close();
  }
  const actions = {
    create,
    openNote,
    changeStatus,
    show,
    drag,
    reveal,
    scope: JSON.stringify([term, filter, view === "table" && value?.sort]),
    edit: (anchor, task) => show({ kind: "editor", task, status: task.status, noteId: task.note.id, anchor }),
  };

  const shortcuts = useEffectEvent((e) => {
    if (
      popup ||
      e.defaultPrevented ||
      e.isComposing ||
      e.altKey ||
      e.shiftKey ||
      document.querySelector(".workbench .overlay")
    )
      return;
    if (!(e.metaKey || e.ctrlKey)) return;
    if (e.code === "KeyF") {
      e.preventDefault();
      search.current.focus();
      search.current.select();
    } else if (e.key === "Enter") {
      e.preventDefault();
      create(add.current);
    }
  });
  useEffect(() => {
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  }, []);

  return (
    <section className="tasks" aria-label="Задачи">
      <div className="tasks-tools">
        <div className="task-views" role="group" aria-label="Вид задач">
          {views.map(([key, Icon, name]) => (
            <button key={key} aria-pressed={view === key} onClick={() => prefs({ view: key })}>
              <Icon size={16} />
              {name}
            </button>
          ))}
        </div>
        <div className="task-search">
          <Search size={16} />
          <input
            ref={search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Поиск задач"
            placeholder="Поиск"
            title="Поиск задач (⌘F)"
            onKeyDown={(e) => {
              if (e.key === "Escape" && !e.nativeEvent.isComposing) setQuery("");
            }}
          />
          {query && (
            <button
              className="task-icon"
              aria-label="Очистить поиск"
              onClick={() => {
                setQuery("");
                search.current.focus();
              }}
            >
              <X size={14} />
            </button>
          )}
        </div>
        <button
          className="task-filter-toggle"
          aria-label="Фильтр"
          title="Фильтр по заметке и статусу"
          aria-haspopup="dialog"
          aria-expanded={popup?.kind === "filter"}
          data-active={filtered}
          onClick={(e) => show({ kind: "filter", anchor: e.currentTarget })}
        >
          <ListFilter size={16} />
          <span>Фильтр</span>
        </button>
        <button
          ref={add}
          className="task-primary task-new"
          title="Новая задача (⌘↵)"
          aria-label="Новая задача"
          onClick={(e) => create(e.currentTarget)}
        >
          <Plus size={16} />
          Новая<span> задача</span>
        </button>
      </div>
      {filtered && (
        <div className="task-filters">
          {filter.noteId && (
            <button onClick={() => setFilter({ ...filter, noteId: "" })}>
              <span>{preferred?.id === filter.noteId ? sourceName(preferred) : "Заметка недоступна"}</span>
              <X size={13} />
            </button>
          )}
          {filter.status && (
            <button onClick={() => setFilter({ ...filter, status: "" })}>
              {statuses[filter.status] ?? "Незавершённые"}
              <X size={13} />
            </button>
          )}
        </div>
      )}
      {tasks.length ? (
        view === "board" ? (
          <Board tasks={tasks} actions={actions} />
        ) : (
          <Table tasks={tasks} actions={actions} sort={value?.sort} setSort={(sort) => prefs({ sort })} />
        )
      ) : (
        <div className="task-empty">
          {term || filtered ? (
            <>
              <SearchX size={32} />
              <strong>Ничего не найдено</strong>
              <button onClick={reset}>Сбросить поиск и фильтры</button>
            </>
          ) : (
            <>
              <ListChecks size={36} />
              <strong>Пока нет задач</strong>
              <p>
                Начните строку в заметке с <code>- [ ]</code> или создайте задачу здесь.
              </p>
              <button onClick={(e) => create(e.currentTarget)}>
                <Plus size={16} />
                Добавить задачу
              </button>
            </>
          )}
        </div>
      )}
      {popup && (
        <TaskPopup
          popup={popup}
          notes={notes}
          close={close}
          save={save}
          changeStatus={changeStatus}
          filter={filter}
          setFilter={setFilter}
        />
      )}
    </section>
  );
}
