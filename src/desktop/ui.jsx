import React, { useState, useRef, useContext, createContext } from "react";
import {
  LampDesk,
  Sun,
  Wallet,
  AudioLines,
  CalendarDays,
  Globe,
  Lightbulb,
  ShoppingBag,
  Coffee,
  BookOpen,
  Images,
  TrainFront,
  Map,
  FileText,
  ChevronRight,
  ChevronLeft,
  Search,
  Check,
  Plus,
  X,
  Star,
  PanelLeft,
  PanelRight,
  Ellipsis,
  SquarePen,
  CornerDownLeft,
  Type,
  Minus,
  Maximize2,
  Braces,
  Moon,
  Folder,
} from "lucide-react";
import { folders, label, pictures } from "./data";
export const Context = createContext(null);
export const useDesk = () => useContext(Context);
export function Space() {
  return <i className="d-space" />;
}
export function Lights() {
  return (
    <div className="d-lights" aria-hidden="true">
      <i />
      <i />
      <i />
    </div>
  );
}
export function Tool({ icon: Icon, name, children, run, size = 17, cls = "", ...attr }) {
  return (
    <button type="button" className={"d-tool " + cls} title={name} aria-label={name} onClick={run} {...attr}>
      {Icon ? <Icon size={size} /> : children}
    </button>
  );
}
export function Logo() {
  return (
    <svg
      aria-hidden="true"
      width="23"
      height="23"
      viewBox="0 0 24 24"
      fill="none"
      style={{ color: "var(--logo-ink,currentColor)" }}
    >
      <path d="M3 12c0-4.9 4.1-9 9-9h3.5L9 16.8c-2.6.1-6-1.6-6-4.8Z" fill="currentColor" />
      <path d="M21 12c0 4.9-4.1 9-9 9H8.5L15 7.2c2.6-.1 6 1.6 6 4.8Z" fill="currentColor" />
    </svg>
  );
}
const icons = [
  LampDesk,
  Sun,
  Wallet,
  AudioLines,
  CalendarDays,
  Globe,
  Lightbulb,
  ShoppingBag,
  Coffee,
  BookOpen,
  Images,
  TrainFront,
  Map,
];
export const hues = [
  "#dc6943",
  "#dd9625",
  "#559c80",
  "#9c76d4",
  "#548dd3",
  "#498d9c",
  "#dc8830",
  "#c36372",
  "#9b7254",
  "#509b87",
  "#7787d3",
  "#8591b9",
  "#719481",
];
export function Glyph({ p, size = 16, plain = false }) {
  const Icon = plain ? FileText : icons[p.id] || FileText;
  return <Icon className="d-glyph" style={{ "--ink": hues[p.id] || "currentColor" }} size={size} />;
}
export function Line({ p, tail, plain = false, goTo, cls = "" }) {
  const { active, go } = useDesk();
  return (
    <button
      className={"d-line " + cls}
      data-selected={p === active}
      onClick={() => (goTo ? goTo(p) : go(p.id))}
      title={label(p)}
    >
      <Glyph p={p} plain={plain} />
      <span className="d-clip">{label(p)}</span>
      {tail}
    </button>
  );
}
export function SideButton() {
  const { side, show } = useDesk();
  return (
    <Tool
      name={side ? "Скрыть боковую панель" : "Показать боковую панель"}
      run={() => show(!side)}
      icon={PanelLeft}
    />
  );
}
export function InspectorButton() {
  const { inspector, inspect } = useDesk();
  return (
    <Tool
      name={inspector ? "Скрыть правую панель" : "Показать правую панель"}
      run={() => inspect(!inspector)}
      icon={PanelRight}
    />
  );
}
export function NewButton() {
  const { create } = useDesk();
  return <Tool name="Новая заметка (⌘N)" icon={SquarePen} run={() => create()} />;
}
export function FindButton() {
  const { find } = useDesk();
  return <Tool name="Поиск (⌘K)" icon={Search} run={find} />;
}
export function History() {
  const { travel, canBack, canNext } = useDesk();
  return (
    <div className="d-history">
      <Tool name="Назад" icon={ChevronLeft} run={() => travel(-1)} disabled={!canBack} />
      <Tool name="Вперёд" icon={ChevronRight} run={() => travel(1)} disabled={!canNext} />
    </div>
  );
}
export function More() {
  const { open } = useDesk();
  return <Tool name="Меню страницы" icon={Ellipsis} size={19} run={() => open("menu")} />;
}
export function Pin() {
  const { active, star } = useDesk();
  return (
    <Tool
      name={active.star ? "Убрать из избранного" : "В избранное"}
      run={star}
      cls={"d-star" + (active.star ? " starred" : "")}
    >
      <Star fill={active.star ? "currentColor" : "none"} size={17} />
    </Tool>
  );
}
export function Aa() {
  const { open } = useDesk();
  return (
    <Tool name="Вид текста" run={() => open("font")} cls="d-aa">
      Aa
    </Tool>
  );
}
export function Crumb({ short = false }) {
  const { active, index, open } = useDesk();
  return (
    <div className="d-crumb">
      <button onClick={() => open("folder")}>
        {index === 7 && <Folder size={14} />}
        {folders[active.group]}
      </button>
      {!short && (
        <>
          <ChevronRight size={13} />
          <span className="d-clip">{label(active)}</span>
        </>
      )}
    </div>
  );
}
export function Tabs() {
  const { tabs, active, go, closeTab, note, create, index } = useDesk();
  return (
    <div className="d-tabs">
      {tabs.map((id) => {
        const p = note(id);
        return (
          <div key={id} className="d-tab" data-selected={active.id === id}>
            <button onClick={() => go(id)} title={label(p)}>
              <Glyph size={15} p={p} plain={index === 7} />
              <span className="d-clip">
                {label(p)}
                {index === 7 ? ".md" : ""}
              </span>
            </button>
            {tabs.length > 1 && (
              <Tool icon={X} name={"Закрыть " + label(p)} size={13} run={() => closeTab(id)} />
            )}
          </div>
        );
      })}
      <Tool name="Создать заметку во вкладке" icon={Plus} run={() => create()} />
    </div>
  );
}
function SearchBox({ kind }) {
  const { pages, active, open, pair, go, create } = useDesk();
  const [q, setQ] = useState(""),
    [i, choose] = useState(0);
  const list = useRef();
  const query = q.trim().toLowerCase();
  const rank = (p) => {
    const title = p.title.toLowerCase();
    return title === query ? 0 : title.startsWith(query) ? 1 : title.includes(query) ? 2 : 3;
  };
  const filtered = pages
    .filter(
      (p) =>
        (kind !== "other" || p !== active) &&
        (kind !== "favorites" || p.star) &&
        (kind !== "folder" || p.group === active.group) &&
        [p.title, p.body, ...p.tags].join(" ").toLowerCase().includes(query),
    )
    .sort((a, b) => (query ? rank(a) - rank(b) : 0));
  function pick(p) {
    if (!p) return;
    if (kind === "other") {
      pair(p.id);
      open(null);
    } else go(p.id);
  }
  function onKey(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (filtered.length) pick(filtered[i]);
      else if (kind === "search") create(q.trim());
    } else if (["ArrowDown", "ArrowUp"].includes(e.key) && filtered.length) {
      e.preventDefault();
      const n = (i + filtered.length + (e.key === "ArrowDown" ? 1 : -1)) % filtered.length;
      choose(n);
      list.current.children[n]?.scrollIntoView({ block: "nearest" });
    }
  }
  const heading =
    { other: "Вторая заметка", favorites: "Избранное", folder: folders[active.group] }[kind] ||
    "Поиск по заметкам";
  return (
    <section className="d-search d-pop" aria-label={heading} role="dialog">
      <header>
        <Search size={20} />
        <input
          autoFocus
          aria-label={heading}
          placeholder={heading}
          value={q}
          onKeyDown={onKey}
          onChange={(e) => {
            setQ(e.target.value);
            choose(0);
            list.current.scrollTop = 0;
          }}
        />
        <Tool icon={X} name="Закрыть" run={() => open(null)} />
      </header>
      <div className="d-scroll" ref={list}>
        {filtered.map((p, j) => (
          <button
            onMouseMove={() => choose(j)}
            onClick={() => pick(p)}
            className="d-line"
            data-selected={i === j}
            key={p.id}
          >
            <Glyph p={p} />
            <span className="d-clip">{label(p)}</span>
            <small>{folders[p.group]}</small>
            {i === j && <CornerDownLeft size={16} />}
          </button>
        ))}
        {!filtered.length && <p>Здесь пока нет записей</p>}
      </div>
      {kind === "search" && (
        <button className="d-line" onClick={() => create(q.trim())}>
          <Plus size={16} />
          <span className="d-clip">{q.trim() ? "Создать «" + q.trim() + "»" : "Новая заметка"}</span>
          <kbd>⌘N</kbd>
        </button>
      )}
    </section>
  );
}
export function Photo({ id, cls = "" }) {
  const { open } = useDesk();
  return (
    <button
      className={"d-photo " + cls}
      style={{ "--picture": "var(--" + pictures[id][0] + ")" }}
      title={pictures[id][2]}
      aria-label={pictures[id][2]}
      onClick={() => open(id)}
    />
  );
}
export function Overlay() {
  const {
    popup,
    open,
    active,
    create,
    find,
    resize,
    size,
    syntax,
    markdown,
    dark,
    toggleTheme,
    wide,
    widen,
    mutate,
    star,
  } = useDesk();
  const close = () => open(null);
  const act = (fn) => () => {
    close();
    fn();
  };
  const image = typeof popup === "number";
  return (
    <div
      className={
        "d-overlay " + (image ? "d-photo-view" : popup === "menu" || popup === "font" ? "d-menu-view" : "")
      }
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      {image ? (
        <figure>
          <div style={{ backgroundImage: "var(--" + pictures[popup][0] + ")" }} />
          <figcaption>
            {pictures[popup][2]}
            <Space />
            {pictures[popup][1]} / Unsplash
          </figcaption>
          <Tool icon={X} name="Закрыть" run={close} />
        </figure>
      ) : ["menu", "font"].includes(popup) ? (
        <section className="d-menu d-pop" role="dialog" aria-label="Вид заметки">
          <div className="d-line">
            <Type size={16} />
            Кегль
            <Space />
            <Tool name="Меньше" run={() => resize(size - 1)} icon={Minus} disabled={size <= -3} />
            <span>
              {size > 0 ? "+" : ""}
              {size || "А"}
            </span>
            <Tool name="Больше" run={() => resize(size + 1)} icon={Plus} disabled={size >= 6} />
          </div>
          {[
            [Maximize2, "Широкая страница", () => widen(!wide), wide],
            [Braces, "Разметка Markdown", () => markdown(!syntax), syntax],
            [dark ? Sun : Moon, dark ? "Светлая тема" : "Тёмная тема", toggleTheme],
            ...(popup === "menu"
              ? [
                  [Star, "Избранное", star, active.star],
                  [Search, "Поиск", find],
                  [Plus, "Новая заметка", () => create()],
                ]
              : []),
          ].map(([Icon, title, fn, checked]) => (
            <button key={title} className="d-line" onClick={act(fn)}>
              <Icon size={16} />
              {title}
              <Space />
              {checked && <Check size={16} />}
            </button>
          ))}
        </section>
      ) : popup === "cover" ? (
        <section className="d-pop d-covers">
          <header>
            Обложка
            <Space />
            <Tool icon={X} name="Закрыть" run={close} />
          </header>
          {pictures.map(([key, author, title], i) => (
            <button
              key={key}
              style={{ backgroundImage: "var(--" + key + ")" }}
              aria-label={title}
              title={author + " / Unsplash"}
              onClick={act(() => mutate(active, { photo: i }))}
            />
          ))}
        </section>
      ) : (
        <SearchBox kind={popup} />
      )}
    </div>
  );
}
