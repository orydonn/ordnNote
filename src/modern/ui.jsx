import React, { createContext, useContext, useLayoutEffect, useRef, useState } from "react";
import {
  Search,
  Plus,
  ChevronRight,
  Clock3,
  Layers3,
  BookOpen,
  Box,
  Link2,
  Type,
  AudioLines,
  MountainSnow,
  CalendarDays,
  Headphones,
  FileText,
  Star,
  SquarePen,
  PanelLeft,
  Ellipsis,
  Hash,
  CircleDashed,
  CornerDownLeft,
  Command,
  X,
  Image,
  CopyPlus,
  ArrowUp,
  ArrowDown,
  NotebookText,
  SwatchBook,
  Shapes,
  Asterisk,
  Sun,
  Moon,
} from "lucide-react";
import { topics, states, label, covers } from "./data";
import { Blocks } from "./Blocks";
export const Workspace = createContext();
export const useSpace = () => useContext(Workspace);
export const icons = {
  layers: Layers3,
  spark: Asterisk,
  type: Type,
  swatches: SwatchBook,
  mountain: MountainSnow,
  book: BookOpen,
  box: Box,
  audio: AudioLines,
  link: Link2,
  headphones: Headphones,
  calendar: CalendarDays,
  file: FileText,
};
const hues = {
  orange: ["#e27726", "#ffb04a", "#ed5b18"],
  lavender: ["#8f79df", "#c4b8ff", "#7667d9"],
  blue: ["#377adb", "#62aafa", "#2460ca"],
  sky: ["#469cce", "#72d3ed", "#3570d6"],
  green: ["#319673", "#85d2a7", "#18966b"],
  coral: ["#d56248", "#ff9568", "#cf443c"],
  plum: ["#a576c8", "#d7a1ee", "#8749bd"],
  pink: ["#d46191", "#f6a0bc", "#db4a83"],
  amber: ["#c88a25", "#fed96b", "#e0981d"],
  gray: ["#86878c", "#b6bac1", "#797c81"],
};
export function Mark({ p, size = 17, hero = false }) {
  const Icon = icons[p.icon] || FileText;
  const [tone, a, b] = hues[p.color] || hues.gray;
  if (!hero)
    return (
      <Icon
        size={size}
        style={{ color: "color-mix(in srgb," + tone + " 82%,var(--text))" }}
        strokeWidth={p.icon === "spark" ? 3 : 1.9}
      />
    );
  return (
    <span className={"page-mark mark-" + p.icon} style={{ "--tone": tone, "--a": a, "--b": b }}>
      {p.icon === "layers" ? (
        <span className="layers-logo">
          <i />
          <i />
          <i />
        </span>
      ) : p.icon === "spark" ? (
        <span className="flower">
          {Array.from({ length: 6 }, (_, i) => (
            <i key={i} style={{ transform: "translate(-50%,-50%) rotate(" + i * 30 + "deg)" }} />
          ))}
        </span>
      ) : (
        <Icon size={36} strokeWidth={1.9} />
      )}
    </span>
  );
}
export function Button({ i: Icon, text, children, cls = "", size = 17, ...rest }) {
  return (
    <button type="button" className={"i-btn " + cls} title={text} aria-label={text} {...rest}>
      {Icon && <Icon size={size} />}
      {children}
    </button>
  );
}
export function Traffic() {
  return (
    <span className="lights" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}
export function Brand() {
  return (
    <div className="brand-v2">
      <span>
        <span />
      </span>
      ordnNote
    </div>
  );
}
export function Trail({ p }) {
  const { active, find } = useSpace();
  p = p || active;
  return (
    <button className="trail" onClick={() => find()}>
      <span>{p.id === 0 ? "Проекты" : topics[p.group]}</span>
      <ChevronRight size={14} />
      <Mark p={p} size={16} />
      <b>{label(p)}</b>
    </button>
  );
}
export function Actions({ p, show = "star menu" }) {
  const { active, mutate, find, create, setSide, side, popup, setPopup, toggleTheme, dark } = useSpace();
  p = p || active;
  const tools = {
    star: [
      Star,
      p.star ? "Открепить страницу" : "Закрепить страницу",
      () => mutate(p, { star: !p.star }),
      p.star ? "pinned" : "",
    ],
    menu: [Ellipsis, "Действия со страницей", () => setPopup(popup === "actions" ? null : "actions")],
    find: [Search, "Найти страницу или команду (⌘K)", () => find()],
    new: [SquarePen, "Новая страница (⌘N)", () => create()],
    side: [PanelLeft, side ? "Скрыть панель" : "Показать панель", () => setSide(!side)],
    theme: [dark ? Sun : Moon, dark ? "Светлая тема" : "Тёмная тема", toggleTheme],
  };
  return (
    <div className="tools-v2">
      {show.split(" ").map((k) => {
        const [Icon, text, fn, cls] = tools[k];
        return <Button key={k} i={Icon} text={text} onClick={fn} cls={cls} />;
      })}
    </div>
  );
}
export function PageTitle({ p }) {
  const { mutate, mini } = useSpace();
  const ref = useRef();
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && el !== document.activeElement && el.textContent !== p.title) el.textContent = p.title;
  }, [p.title]);
  if (mini) return <h1>{label(p)}</h1>;
  return (
    <h1
      ref={ref}
      className="doc-title"
      contentEditable="plaintext-only"
      role="textbox"
      aria-label="Заголовок страницы"
      data-empty="Без названия"
      spellCheck={false}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.closest(".page-content").querySelector(".mb-text")?.focus();
        }
      }}
      onInput={(e) => mutate(p, { title: e.currentTarget.textContent.replace(/\n/g, " ") })}
    />
  );
}
export function Status({ p, read = false }) {
  const { mutate } = useSpace();
  const Tag = read ? "span" : "button";
  return (
    <Tag
      className={"status s" + p.status}
      {...(!read && { title: "Сменить статус", onClick: () => mutate(p, { status: (p.status + 1) % 3 }) })}
    >
      <i />
      {states[p.status]}
    </Tag>
  );
}
export function Body({ p, compact = false, highlight, selectLine }) {
  const { mutate, mini } = useSpace();
  return (
    <Blocks
      key={p.id}
      value={p.body}
      mini={mini}
      compact={compact}
      highlight={highlight}
      onChange={(v, remap) => {
        const patch = { body: v };
        if (p.threads?.length) patch.threads = p.threads.map((t) => ({ ...t, line: remap(t.line) }));
        if (selectLine) selectLine(remap(highlight));
        mutate(p, patch);
      }}
    />
  );
}
export function Props({ p, expanded = false }) {
  return expanded ? (
    <div className="props">
      <span>
        <CircleDashed />
        Статус
      </span>
      <Status p={p} />
      <span>
        <Hash />
        Раздел
      </span>
      <div className="prop-value">{p.id === 0 ? "Проекты" : topics[p.group]}</div>
      <span>
        <Clock3 />
        Изменено
      </span>
      <div>
        {p.updated.includes(":") ? "Сегодня в " : ""}
        {p.updated}
      </div>
    </div>
  ) : (
    <div className="meta-v2">
      <Status p={p} />
      <Clock3 size={15} />
      {p.updated.includes(":") ? "Сегодня в " : ""}
      {p.updated}
    </div>
  );
}
export function Tabs({ small = false }) {
  const { tabs, active, pages, go, create, closeTab } = useSpace();
  return (
    <div className={"doc-tabs " + (small ? "small" : "")}>
      {tabs.map((id) => {
        const p = pages.find((n) => n.id === id);
        return (
          <div className={"doc-tab " + (id === active.id ? "chosen" : "")} key={id}>
            <button onClick={() => go(id)}>
              <Mark p={p} size={16} />
              <span>{label(p)}</span>
            </button>
            {active.id === id && tabs.length > 1 && (
              <Button text="Закрыть вкладку" i={X} size={14} onClick={() => closeTab(id)} />
            )}
          </div>
        );
      })}
      <Button text="Новая вкладка" i={Plus} size={17} onClick={() => create()} />
    </div>
  );
}
export function SearchBox({ simple = false }) {
  const { find } = useSpace();
  return (
    <button className={"note-search " + (simple ? "simple" : "")} onClick={() => find()}>
      <Search size={17} />
      Поиск<kbd>⌘ K</kbd>
    </button>
  );
}
export function Side({ history = false }) {
  const { active, pages, go, create, side, find, recent } = useSpace();
  const [branch, expand] = useState(0);
  if (!side) return null;
  const row = (p, more = false) => (
    <button className={"navline " + (p.id === active.id ? "here" : "")} key={p.id} onClick={() => go(p.id)}>
      <Mark p={p} />
      <span>{label(p)}</span>
      {more && <small>{p.updated}</small>}
    </button>
  );
  const list = recent.map((id) => pages.find((p) => p.id === id));
  return (
    <aside className={"doc-side " + (history ? "recency" : "")}>
      <div className="side-controls">
        <Traffic />
        <div className="flex" />
        <Actions show="side new" />
      </div>
      <div className="side-brand">
        <Brand />
      </div>
      <SearchBox simple={history} />
      <div className="scroll-v2 side-scroll">
        {history ? (
          <>
            <div className="s-caption">
              Недавние
              <Clock3 size={14} />
            </div>
            {list.slice(0, 5).map((p) => row(p, true))}
            <div className="s-caption">Ранее</div>
            {list.slice(5, 11).map((p) => row(p))}
          </>
        ) : (
          <>
            <button className="s-caption" onClick={() => find("pinned")}>
              Закреплённые
              <ChevronRight size={14} />
            </button>
            {pages.filter((p) => p.star).map((p) => row(p))}
            <div className="s-caption">Пространства</div>
            {topics.map((t, i) => (
              <div key={i}>
                <button
                  className={"navline group-line " + (branch === i ? "open" : "")}
                  onClick={() => expand(branch === i ? -1 : i)}
                >
                  <ChevronRight size={15} />
                  {React.createElement([Shapes, NotebookText, BookOpen, CalendarDays][i], { size: 16 })}
                  <span>{i === 0 ? "Проекты" : t}</span>
                </button>
                {i === branch && (
                  <div className="branch-v2">{pages.filter((p) => p.group === i).map((p) => row(p))}</div>
                )}
              </div>
            ))}
          </>
        )}
      </div>
      <button className="side-new" onClick={() => create()}>
        <Plus size={17} />
        Новая страница<kbd>⌘ N</kbd>
      </button>
    </aside>
  );
}
export function Rail() {
  const { pages, active, go, find, create } = useSpace();
  return (
    <aside className="rail-v2">
      <Button i={Search} text="Поиск" onClick={() => find()} />
      <Button i={SquarePen} text="Новая страница" onClick={() => create()} />
      <hr />
      {pages.slice(0, 9).map((p) => (
        <Button key={p.id} cls={active.id === p.id ? "here" : ""} text={label(p)} onClick={() => go(p.id)}>
          <Mark p={p} size={20} />
        </Button>
      ))}
      <div className="flex" />
      <Actions show="theme" />
    </aside>
  );
}
export function Swatches() {
  return (
    <div className="color-list">
      {["#FF5F21", "#F9C552", "#164CD8", "#CFD3E5", "#242323"].map((c, i) => (
        <span key={c} style={{ background: c, color: [1, 3].includes(i) ? "#111" : "#fff" }}>
          {c}
        </span>
      ))}
    </div>
  );
}
export function Doc({
  p,
  compact = false,
  mark = true,
  meta = true,
  expanded = false,
  children,
  showCover = false,
}) {
  return (
    <article className={"page-content " + (compact ? "narrow" : "") + (showCover ? " has-cover" : "")}>
      {mark && <Mark p={p} hero />}
      <PageTitle p={p} />
      {meta && <Props p={p} expanded={expanded} />}
      {p.icon === "swatches" && <Swatches />}
      <Body p={p} compact={compact} />
      {children}
    </article>
  );
}
export const Cover = ({ cover, cls = "" }) => (
  <div aria-hidden="true" className={"banner b-" + (cover || "paper") + " " + cls} />
);
export function CommandPalette() {
  const { active, index, create, popup, setPopup, pages, go, recent, mutate, toggleTheme, dark, mini } =
    useSpace();
  const [q, setQ] = useState(""),
    [cursor, move] = useState(0);
  const pinned = popup === "pinned",
    more = popup === "actions";
  const root = useRef(null);
  const opts = recent
    .map((id) => pages.find((n) => n.id === id))
    .filter(
      (p) =>
        (!pinned || p.star) &&
        (!q || [p.title, p.body, topics[p.group]].join(" ").toLowerCase().includes(q.toLowerCase())),
    )
    .map((p) => ({
      p,
      title: label(p),
      kind: pinned ? "Закреплённые" : q ? "Страницы" : "Недавние",
      run: () => go(p.id),
    }));
  const actions = [
    { icon: Plus, title: "Новая страница", hint: "⌘ N", run: () => create() },
    { icon: CopyPlus, title: "Дублировать страницу", run: () => create(active) },
    {
      icon: Star,
      title: active.star ? "Открепить страницу" : "Закрепить страницу",
      run: () => mutate(active, { star: !active.star }),
    },
    {
      icon: dark ? Sun : Moon,
      title: dark ? "Включить светлую тему" : "Включить тёмную тему",
      run: toggleTheme,
    },
  ];
  if (more && ![7, 9].includes(index))
    actions.splice(2, 0, {
      icon: Image,
      title: "Сменить обложку",
      run: () => mutate(active, { cover: covers[(covers.indexOf(active.cover) + 1) % 3], customCover: true }),
    });
  const items = more
    ? actions
    : [
        ...opts.slice(0, q || pinned ? opts.length : 4),
        ...(!pinned ? actions.filter((x) => x.title.toLowerCase().includes(q.toLowerCase())) : []),
      ];
  function choose(i) {
    if (!items[i]) return;
    setPopup(null);
    items[i].run();
  }
  function keys(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      setPopup(null);
    }
    if (e.key === "Enter") {
      e.preventDefault();
      choose(cursor);
    }
    if (!items.length || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const next = (cursor + items.length + (e.key === "ArrowDown" ? 1 : -1)) % items.length;
    move(next);
    root.current.querySelectorAll(".cmd-item")[next]?.scrollIntoView({ block: "nearest" });
  }
  return (
    <div
      className={"cmd-back " + (more ? "popover" : "")}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setPopup(null);
      }}
      onKeyDown={keys}
    >
      <div className="cmd-box" role="dialog" aria-label={more ? "Действия" : "Поиск и команды"} ref={root}>
        {!more && (
          <div className="cmd-query">
            <Search size={22} />
            <input
              autoFocus={!mini}
              aria-label="Поиск"
              value={q}
              placeholder={pinned ? "Поиск в закреплённых" : "Найти страницу или команду…"}
              onChange={(e) => {
                setQ(e.target.value);
                move(0);
              }}
            />
            <Button text="Закрыть" onClick={() => setPopup(null)}>
              <kbd>esc</kbd>
            </Button>
          </div>
        )}
        <div className="scroll-v2 cmd-results">
          {items.map(({ p, title, kind = "Действия", hint, icon: Icon }, i) => (
            <React.Fragment key={p ? "p" + p.id : title}>
              {!more && (i === 0 || kind !== (items[i - 1]?.kind || "Действия")) && <p>{kind}</p>}
              <button
                className={"cmd-item " + (i === cursor ? "picked" : "")}
                onPointerMove={() => move(i)}
                onClick={() => choose(i)}
                autoFocus={!mini && more && i === 0}
              >
                {p ? <Mark p={p} size={18} /> : <Icon size={17} />}
                <span>{title}</span>
                {p ? (
                  <small>{p.id === 0 ? "Проекты" : topics[p.group]}</small>
                ) : hint ? (
                  <kbd>{hint}</kbd>
                ) : null}
                {i === cursor && !more && <CornerDownLeft size={15} />}
              </button>
            </React.Fragment>
          ))}
          {!items.length && <p>По этому запросу ничего не нашлось.</p>}
        </div>
        {!more && (
          <div className="cmd-footer">
            <ArrowUp />
            <ArrowDown /> Выбрать <CornerDownLeft /> Открыть <span className="flex" />
            <Command /> K
          </div>
        )}
      </div>
    </div>
  );
}
