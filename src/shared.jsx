import React, { useContext, createContext, useState, useRef, useLayoutEffect } from "react";
import {
  Search,
  SquarePen,
  Pencil,
  Star,
  CalendarDays,
  Check,
  ChevronRight,
  X,
  FileText,
  BookOpen,
  Sun,
  PencilLine,
  AudioLines,
  Palette,
  Camera,
  Coffee,
  Plane,
  Mountain,
  Map,
  Library,
  BriefcaseBusiness,
  User,
} from "lucide-react";
import { folders, date, caption } from "./data";
export const Session = createContext();
export const useNotes = () => useContext(Session);
export const noteIcons = [
  Map,
  Coffee,
  Mountain,
  PencilLine,
  BookOpen,
  Camera,
  AudioLines,
  Palette,
  Plane,
  Sun,
];
export const folderIcons = [Plane, BriefcaseBusiness, User, Library];
export const NoteIcon = ({ n, ...props }) => React.createElement(noteIcons[n.id] || FileText, props);
export const Dots = () => (
  <span aria-hidden="true" className="dots">
    <i />
    <i />
    <i />
  </span>
);
export const Art = ({ n, cls = "" }) =>
  n.art ? (
    <div
      role="img"
      aria-label={
        { kyoto: "Пагода Ясака в осеннем Киото", lake: "Вид на Фудзи с озера", palette: "Образцы цветов" }[
          n.art
        ]
      }
      className={"art " + n.art + " " + cls}
    />
  ) : null;
export function Btn({ label, icon: Icon, children, className = "", size = 18, ...others }) {
  return (
    <button aria-label={label} title={label} className={"btn " + className} {...others}>
      {Icon && <Icon size={size} />}
      {children}
    </button>
  );
}
export function Tools({ actions = "search new", n, children }) {
  const { active, find, create, openEditor, update } = useNotes();
  n = n || active;
  return (
    <div className="tools">
      {children}
      {actions.split(" ").map(
        (key) =>
          ({
            search: <Btn key={key} label="Поиск (⌘K)" icon={Search} onClick={() => find()} />,
            edit: <Btn key={key} label="Редактировать" icon={Pencil} onClick={() => openEditor(n)} />,
            star: (
              <Btn
                key={key}
                label={n.starred ? "Убрать из избранного" : "В избранное"}
                className={n.starred ? "starred" : ""}
                icon={Star}
                onClick={() => update(n, { starred: !n.starred })}
              />
            ),
            new: <Btn key={key} label="Новая заметка (⌘N)" icon={SquarePen} onClick={() => create()} />,
          })[key],
      )}
    </div>
  );
}
export function SearchBar({ text = "Поиск", className = "" }) {
  const { find } = useNotes();
  return (
    <button className={"searchbar " + className} onClick={() => find()}>
      <Search size={17} />
      {text}
      <kbd>⌘ K</kbd>
    </button>
  );
}
// Let the browser own the selection while typing in a note.
export function Editable({
  value,
  onChange,
  as: Tag = "div",
  className = "",
  label = "Текст заметки",
  single = false,
}) {
  const ref = useRef();
  useLayoutEffect(() => {
    if (ref.current && ref.current !== document.activeElement && ref.current.innerText !== value)
      ref.current.textContent = value;
  }, [value]);
  const { mini } = useNotes();
  if (mini) return <Tag className={className}>{value}</Tag>;
  return (
    <Tag
      ref={ref}
      className={"edit " + className}
      contentEditable="plaintext-only"
      role="textbox"
      aria-label={label}
      spellCheck={false}
      suppressContentEditableWarning
      onKeyDown={(e) => {
        if (single && e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onInput={(e) =>
        onChange(e.currentTarget.innerText.replace(/\n$/, "").replace(single ? /\n/g : /\u0000/g, " "))
      }
    />
  );
}
export function Title({ n }) {
  const { update } = useNotes();
  return (
    <Editable
      as="h1"
      label="Название заметки"
      single
      value={n.title}
      onChange={(title) => update(n, { title })}
    />
  );
}
export function Text({ n, start = 0, end, read = false }) {
  const { update } = useNotes();
  const lines = n.body.split("\n");
  function set(i, v) {
    const next = lines.slice();
    next[i] = v;
    update(n, { body: next.join("\n") });
  }
  return (
    <div className="prose">
      {lines.slice(start, end).map((line, idx) => {
        const i = idx + start,
          mark = line.match(/^(- \[([xX ])\] |## |# |- )/);
        const prefix = mark?.[0] || "",
          value = line.slice(prefix.length),
          task = mark?.[2],
          done = task?.toLowerCase() === "x",
          head = prefix.startsWith("#");
        const words = read ? (
          <span>{value}</span>
        ) : (
          <Editable
            single
            as="span"
            label={head ? "Подзаголовок" : "Текст заметки"}
            value={value}
            onChange={(v) => set(i, prefix + v)}
          />
        );
        if (head) return <h3 key={i}>{words}</h3>;
        if (task)
          return (
            <div key={i} className={"task " + (done ? "done" : "")}>
              <button
                onClick={() => set(i, (done ? "- [ ] " : "- [x] ") + value)}
                role="checkbox"
                aria-label={value}
                aria-checked={done}
              >
                {done && <Check size={14} strokeWidth={3} />}
              </button>
              {words}
            </div>
          );
        return (
          <p key={i}>
            {prefix === "- " ? "• " : ""}
            {words}
          </p>
        );
      })}
    </div>
  );
}
export function Meta({ n }) {
  return (
    <div className="meta">
      <CalendarDays size={15} />
      {date(n)}
      <i /> <span>#{n.tag}</span>
    </div>
  );
}
export function Dialog({ state, close }) {
  const { all, select, openEditor, design, save } = useNotes();
  const [query, filter] = useState(""),
    [draft, set] = useState(state.note);
  const items = all.filter(
    (n) =>
      (!state.starred || n.starred) &&
      [n.title, n.tag, n.body, folders[n.folder]].join(" ").toLowerCase().includes(query.toLowerCase()),
  );
  function pick(n) {
    select(n);
    close();
    if ([4, 5, 8].includes(design)) openEditor(n);
  }
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) close();
      }}
    >
      <section
        className={"dialog " + (draft ? "compose" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={draft ? "Редактор" : "Поиск заметок"}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            close();
          }
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && draft && draft.title.trim()) save(draft);
        }}
      >
        {draft ? (
          <>
            <div className="dialoghead">
              {state.fresh ? "Новая заметка" : "Редактирование"}
              <Btn icon={X} label="Закрыть" onClick={close} />
            </div>
            <input
              aria-label="Заголовок"
              placeholder="Название"
              autoFocus={state.fresh}
              value={draft.title}
              onChange={(e) => set({ ...draft, title: e.target.value })}
            />
            <textarea
              autoFocus={!state.fresh}
              placeholder="Начни писать…"
              aria-label="Текст"
              value={draft.body}
              onChange={(e) => set({ ...draft, body: e.target.value })}
            />
            <footer>
              <select
                aria-label="Папка"
                value={draft.folder}
                onChange={(e) => set({ ...draft, folder: +e.target.value })}
              >
                {folders.map((f, i) => (
                  <option value={i} key={i}>
                    {f}
                  </option>
                ))}
              </select>
              <button className="confirm" disabled={!draft.title.trim()} onClick={() => save(draft)}>
                Готово <kbd>⌘ ↵</kbd>
              </button>
            </footer>
          </>
        ) : (
          <>
            <div className="dialoghead">
              <Search size={20} />
              <input
                aria-label="Поиск заметок"
                autoFocus
                placeholder={state.starred ? "Найти в избранном" : "Название, текст или метка"}
                value={query}
                onChange={(e) => filter(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && items.length) pick(items[0]);
                }}
              />
              <Btn label="Закрыть" icon={X} onClick={close} />
            </div>
            <div className="results">
              {items.map((n) => (
                <button key={n.id} onClick={() => pick(n)}>
                  <NoteIcon n={n} />
                  <div>
                    <b>{n.title}</b>
                    <small>{caption(n)}</small>
                  </div>
                  <ChevronRight size={16} />
                </button>
              ))}
              {!items.length && <p>Здесь пока нет подходящих заметок.</p>}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
