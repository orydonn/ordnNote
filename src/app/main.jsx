import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  PanelLeft,
  Search,
  Waypoints,
  Pencil,
  Plus,
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  Pin,
  FolderOpen,
  Folder,
  Settings2,
  Star,
  Ellipsis,
  X,
  ChevronsUpDown,
  Check,
  Braces,
  BookOpen,
  CornerDownLeft,
  FolderPlus,
  Minus,
  Type,
  Bold,
  Italic,
  Heading2,
  Link2,
  Quote,
  List,
  ListChecks,
  Code,
  Strikethrough,
  CheckCheck,
  AlertCircle,
  Archive,
  Sigma,
} from "lucide-react";
import { TypedDocument, ToolHeader, ToolBody, MathMenu } from "./Tools";
import { Editor } from "./Editor";
import { AgentPanel } from "./AgentPanel";
import { useWorkspace } from "./workspace";
import {
  groupChain,
  groupName,
  inGroup,
  initialWorkspace,
  parentGroup,
  title,
  withoutTaskStatus,
} from "./model";
import { folderDragType, layoutFolders, moveDestination } from "./folders";
import * as commands from "./commands";
import { Desk, useDesk, Button, Brand, DocumentIcon, showMenu } from "./ui";
import { ContextPanel, LibraryList, NameDialog, NoteActions, RemoveDialog, Welcome } from "./Library";
import { dragType, migrateBoards, documentFields } from "./documents";
import { loadDrawing } from "./canvas/Canvas";
import { patchSince } from "./changes";
import { readCanvas } from "./canvas/board";

const preview = document.getElementById("root").classList.contains("preview");

function context(e, open, fields) {
  e.preventDefault();
  const anchor = e.type === "click" ? e.currentTarget.getBoundingClientRect() : null;
  open({
    type: "context",
    x: anchor ? anchor.right + 5 : e.clientX,
    y: anchor ? anchor.top : e.clientY,
    ...fields,
  });
}
function WindowTools() {
  const { open, toggleSide, prefs } = useDesk();
  return (
    <div className="window-tools row">
      <div aria-hidden="true" className="lights">
        <i />
        <i />
        <i />
      </div>
      <span className="space" />
      <Button icon={Search} name="Поиск по заметкам (⌘K)" run={() => open({ type: "find" })} />
      <Button icon={PanelLeft} name={prefs.sidebar ? "Скрыть панель" : "Показать панель"} run={toggleSide} />
      <Button
        icon={Plus}
        size={19}
        name="Создать"
        title="Создать  ⌥⌘N"
        aria-haspopup="dialog"
        run={(e) => showMenu(e, open)}
      />
    </div>
  );
}
const timestamp = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" });
const datestamp = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" });
function noteTime(updated) {
  const when = new Date(updated);
  return new Date().toDateString() === when.toDateString()
    ? timestamp.format(when)
    : datestamp.format(when).replace(".", "");
}
function NoteRow({ item, pinned, virtual }) {
  const { go, note, open, dialog } = useDesk();
  const expanded = dialog?.type === "context" && dialog.id === item.id && dialog.pinned === pinned;
  const selected = note.id === item.id && !pinned;
  const anchor = useRef();
  useLayoutEffect(() => {
    if (selected && !virtual) anchor.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  const actions = (e) => context(e, open, { id: item.id, pinned });
  return (
    <div className="note-entry" onContextMenu={actions}>
      <button
        className="row note-row"
        draggable
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData(dragType, item.id);
        }}
        ref={anchor}
        aria-current={selected ? "page" : undefined}
        onClick={() => go(item.id)}
        title={title(item)}
      >
        <DocumentIcon note={item} />
        <span className="clip">{title(item)}</span>
        {pinned && <time>{noteTime(item.updated)}</time>}
      </button>
      <Button
        icon={Ellipsis}
        cls="entry-menu"
        size={16}
        name={"Действия с файлом «" + title(item) + "»"}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        run={actions}
      />
    </div>
  );
}
function NoteRows({ items, top, range, pinned = false }) {
  const start = Math.min(items.length, Math.max(0, Math.floor((range.from - top) / 32)));
  const end = Math.max(start, Math.min(items.length, Math.ceil((range.to - top) / 32)));
  return (
    <div style={{ height: items.length * 32, paddingTop: start * 32 }}>
      {items.slice(start, end).map((n) => (
        <NoteRow item={n} key={n.id} pinned={pinned} virtual={Number.isFinite(range.to)} />
      ))}
    </div>
  );
}
function Group({ node, range, drag }) {
  const { prefs, prefsChange, note, open, dialog } = useDesk();
  const { group, items, children, collapsed, top, height, count, itemsTop } = node;
  if (top + height < range.from || top > range.to) return <div className="project" style={{ height }} />;
  const Icon = collapsed ? Folder : FolderOpen;
  const toggle = () =>
    prefsChange({ folded: collapsed ? prefs.folded.filter((f) => f !== group) : [...prefs.folded, group] });
  const active = note?.group === group || (collapsed && note && inGroup(note.group, group));
  const drop = drag.destination(group);
  return (
    <section className="project" data-group={group}>
      <div
        className={"row group-title" + (active ? " current" : "") + (drag.hover === group ? " dropping" : "")}
        onContextMenu={(e) => context(e, open, { group })}
        {...drop}
      >
        <button
          className="row"
          aria-expanded={!collapsed}
          title={group}
          onClick={toggle}
          draggable
          onDragStart={(e) => drag.start(e, group)}
          onKeyDown={(e) => {
            if (e.key === (collapsed ? "ArrowRight" : "ArrowLeft")) {
              e.preventDefault();
              toggle();
            }
          }}
        >
          {collapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
          <Icon size={16} />
          <span className="clip">{groupName(group)}</span>
        </button>
        <Button
          icon={Plus}
          size={15}
          cls="plus"
          name={"Создать в папке «" + group + "»"}
          aria-haspopup="dialog"
          aria-expanded={dialog?.type === "new" && dialog.group === group}
          run={(e) => showMenu(e, open, "new", group)}
        />
        <Button
          icon={Ellipsis}
          size={15}
          cls="group-menu"
          name={"Действия с папкой «" + group + "»"}
          aria-haspopup="dialog"
          aria-expanded={dialog?.type === "context" && dialog.group === group}
          run={(e) => context(e, open, { group })}
        />
        {!collapsed && <span className="file-count">{count}</span>}
      </div>
      {!collapsed && children.length > 0 && (
        <div
          className={"branches" + (!items.length ? " last" : "")}
          style={{ "--tail": children.at(-1).height - 17 + "px" }}
        >
          {children.map((child) => (
            <Group key={child.group} node={child} range={range} drag={drag} />
          ))}
        </div>
      )}
      {!collapsed && items.length > 0 && (
        <div className="nested" {...drop}>
          <NoteRows items={items} top={itemsTop} range={range} />
        </div>
      )}
    </section>
  );
}
function useFolderDrag() {
  const { move, moveGroup, prefs, prefsChange } = useDesk();
  const [source, setSource] = useState(null);
  const [hover, setHover] = useState(null);
  useEffect(() => {
    if (!hover || !prefs.folded.includes(hover)) return;
    const timer = setTimeout(() => prefsChange({ folded: prefs.folded.filter((f) => f !== hover) }), 600);
    return () => clearTimeout(timer);
  }, [hover, prefs.folded]);
  function start(e, group) {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData(folderDragType, group);
    setSource(group);
  }
  function end() {
    setSource(null);
    setHover(null);
  }
  function destination(group) {
    return {
      onDragOver(e) {
        const types = e.dataTransfer.types;
        const allowed = types.includes(folderDragType)
          ? source && moveDestination(prefs.groups, source, group)
          : group && types.includes(dragType);
        if (!allowed) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setHover(group);
      },
      onDragLeave(e) {
        if (!e.currentTarget.contains(e.relatedTarget)) setHover((old) => (old === group ? null : old));
      },
      onDrop(e) {
        const folder = e.dataTransfer.getData(folderDragType);
        const id = e.dataTransfer.getData(dragType);
        if (!folder && !id) return;
        e.preventDefault();
        end();
        if (folder && folder === source) moveGroup(folder, group);
        else if (group && id) move(id, group);
      },
    };
  }
  return { start, end, hover, destination, promote: source && parentGroup(source) };
}
function Sidebar() {
  const { notes, open, prefs, tool, showTool, revealFolder } = useDesk();
  const nav = useRef();
  const [offset, setOffset] = useState(0);
  const [height, setHeight] = useState(820);
  const drag = useFolderDrag();
  const { pinned, roots, byGroup, activeTop, total } = useMemo(
    () => layoutFolders(notes, prefs),
    [notes, prefs.groups, prefs.folded, prefs.activeId],
  );
  const large = total > 32 * 130;
  const range = large ? { from: offset - 400, to: offset + height + 400 } : { from: 0, to: Infinity };
  useLayoutEffect(() => {
    if (!large) return;
    const observer = new ResizeObserver(() => setHeight(nav.current.clientHeight));
    observer.observe(nav.current);
    return () => observer.disconnect();
  }, [large]);
  useLayoutEffect(() => {
    const el = nav.current;
    const target = byGroup.get(revealFolder.current)?.top;
    revealFolder.current = null;
    const top = target ?? (large ? activeTop : undefined);
    if (top !== undefined && (top < el.scrollTop || top + 34 > el.scrollTop + el.clientHeight)) {
      el.scrollTop = top - el.clientHeight / 2;
      if (large) setOffset(el.scrollTop);
    }
  }, [prefs.activeId, prefs.groups, prefs.folded, activeTop, large]);
  return (
    <aside className="sidebar">
      <WindowTools />
      <div className="row identity">
        <button
          className="row brand"
          aria-label="Меню ordnNote"
          onClick={(e) => showMenu(e, open, "library")}
          title="Меню ordnNote"
        >
          <Brand />
          ordnNote
          <ChevronsUpDown size={14} />
        </button>
        <span className="space" />
        <Button
          name="Граф"
          title="Граф  ⌘2"
          icon={Waypoints}
          data-tool="graph"
          aria-pressed={tool === "graph"}
          run={() => showTool(tool === "graph" ? null : "graph")}
        />
      </div>
      <nav
        aria-label="Заметки"
        className="scroll file-tree"
        onDragEnd={drag.end}
        ref={nav}
        onScroll={large ? (e) => setOffset(e.currentTarget.scrollTop) : undefined}
      >
        {!!pinned.length && (
          <section className="pinned">
            <h2 className="row">
              <Pin size={14} />
              Закреплено
            </h2>
            <NoteRows items={pinned} pinned top={45} range={range} />
          </section>
        )}
        <h2 className={"row project-root" + (drag.hover === "" ? " dropping" : "")} {...drag.destination("")}>
          {drag.promote ? "В корень проектов" : "Проекты"}
          <span className="space" />
          <Button
            icon={FolderPlus}
            name="Создать папку с заметкой"
            size={15}
            run={() => open({ type: "folder" })}
          />
        </h2>
        {roots.map((node) => (
          <Group key={node.group} node={node} range={range} drag={drag} />
        ))}
      </nav>
      {!!prefs.archived.length && (
        <button className="row archive" aria-label="Архив" onClick={() => open({ type: "archive" })}>
          <Archive size={16} />
          Архив
          <span className="space" />
          <small>{prefs.archived.length}</small>
        </button>
      )}
      <div className="row user">
        <span>И</span>Илья
        <span className="space" />
        <Button icon={Settings2} name="Настройки редактора" run={() => open({ type: "prefs" })} />
      </div>
    </aside>
  );
}
function Tab({ id }) {
  const { prefs, go, lookup, closeTab, open } = useDesk();
  const selected = id === prefs.activeId,
    item = lookup(id),
    caption = title(item);
  const anchor = useRef();
  useLayoutEffect(() => {
    if (selected) anchor.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected]);
  return (
    <div
      ref={anchor}
      onContextMenu={(e) => context(e, open, { id })}
      className={"tab row" + (selected ? " selected" : "")}
    >
      <button role="tab" className="row" aria-selected={selected} title={caption} onClick={() => go(id)}>
        <DocumentIcon note={item} />
        <span className="clip">{caption}</span>
      </button>
      {prefs.tabs.length > 1 && (
        <Button cls="close" name={"Закрыть " + caption} icon={X} size={13} run={() => closeTab(id)} />
      )}
    </div>
  );
}
function FolderPath({ group }) {
  const { open } = useDesk();
  const ref = useRef();
  useLayoutEffect(() => {
    // Keep the nearest folder visible in long paths. All ancestors remain
    // reachable with the trackpad or keyboard.
    ref.current.scrollLeft = ref.current.scrollWidth;
  }, [group]);
  return (
    <div className="row folder-path" ref={ref} title={group}>
      {groupChain(group).map((path, i) => (
        <React.Fragment key={path}>
          {i ? <ChevronRight size={13} /> : <Folder size={14} />}
          <button className="clip path" title={path} onClick={() => open({ type: "find", group: path })}>
            {groupName(path)}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
}
function Toolbar() {
  const { prefs, note, star, open, history, travel, tool, saving, error, save } = useDesk();
  if (tool)
    return (
      <ToolHeader>
        <WindowTools />
      </ToolHeader>
    );
  if (!note)
    return (
      <header className="row bar empty-bar">
        {!prefs.sidebar && <WindowTools />}
        <span className="space" />
        <Button name="Вид текста" cls="aa" run={() => open({ type: "prefs" })}>
          Aa
        </Button>
      </header>
    );
  return (
    <>
      <header className="row bar tab-bar">
        {!prefs.sidebar && <WindowTools />}
        <div
          className="row tabs"
          role="tablist"
          onWheel={(e) => {
            if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY;
          }}
        >
          {prefs.tabs.map((id) => (
            <Tab key={id} id={id} />
          ))}
        </div>
        <Button icon={Plus} name="Новая вкладка" run={(e) => showMenu(e, open)} />
        <span className="space" />
        <Button
          name={note.star ? "Открепить" : "Закрепить"}
          cls="star"
          run={() => star(note.id)}
          aria-pressed={note.star}
        >
          <Star size={17} fill={note.star ? "currentColor" : "none"} />
        </Button>
        {!note.kind && (
          <Button name="Вид текста" cls="aa" run={() => open({ type: "prefs" })}>
            Aa
          </Button>
        )}
        <Button icon={Ellipsis} name="Действия с заметкой" run={() => open({ type: "menu" })} />
      </header>
      <div className="row crumb">
        <Button icon={ChevronLeft} name="Назад" disabled={history.pos === 0} run={() => travel(-1)} />
        <Button
          icon={ChevronRight}
          name="Вперёд"
          disabled={history.pos === history.stack.length - 1}
          run={() => travel(1)}
        />
        <FolderPath group={note.group} />
        <ChevronRight size={13} />
        {note.kind ? (
          <button
            className="row rename-doc"
            title="Переименовать"
            onClick={() => open({ type: "rename", id: note.id })}
          >
            <span className="clip">{title(note)}</span>
            <Pencil size={12} />
          </button>
        ) : (
          <span className="clip">{title(note)}</span>
        )}
        <span className="space" />
        {note.kind ? (
          error ? (
            <Button icon={AlertCircle} name="Повторить сохранение" run={save} />
          ) : window.ordn ? (
            <span className="row saved" title={saving ? "Сохранение…" : "Сохранено"}>
              {saving ? "Сохранение…" : <CheckCheck size={15} />}
            </span>
          ) : (
            <span className="demo-label">Демо</span>
          )
        ) : (
          <Button
            icon={Sigma}
            name="Формулы и графики"
            size={16}
            cls="math-trigger"
            run={() => open({ type: "math" })}
          />
        )}
      </div>
    </>
  );
}
function Footer() {
  const { note, prefs, toggleSource, open, error, saving, save } = useDesk();
  const visibleText = prefs.source ? note.text : withoutTaskStatus(note.text);
  const content = visibleText.replace(/^- \[[xX ]\] /gm, "");
  const words = content.match(/[\p{L}\p{N}]+/gu)?.length || 0;
  return (
    <footer className="row status">
      <button className="row" title={note.group} onClick={() => open({ type: "find", group: note.group })}>
        <Folder size={13} />
        <span className="clip">{groupName(note.group)}</span>
      </button>
      <span className="space" />
      {error ? (
        <button className="row error" onClick={save}>
          <AlertCircle size={14} /> Повторить
        </button>
      ) : window.ordn ? (
        <span className="row saved">
          {saving ? (
            "Сохранение…"
          ) : (
            <>
              <CheckCheck size={14} />
              Сохранено
            </>
          )}
        </span>
      ) : (
        <span>Демо</span>
      )}
      <span className="count">
        {words} {{ one: "слово", few: "слова" }[new Intl.PluralRules("ru").select(words)] || "слов"}
      </span>
      <span className="count">{visibleText.length} зн.</span>
      <button onClick={toggleSource} className="row toggle" title="Переключить вид (⌘E)">
        {prefs.source ? (
          <>
            <Braces size={15} />
            Исходник
          </>
        ) : (
          <>
            <BookOpen size={15} />
            Живой просмотр
          </>
        )}
      </button>
    </footer>
  );
}
function Finder() {
  const { notes, dialog, create, go, hide } = useDesk();
  const [query, setQuery] = useState(""),
    [cursor, set] = useState(0);
  const box = useRef();
  const [scroll, setScroll] = useState(0);
  const term = query.trim().toLowerCase();
  function rank(n) {
    const t = title(n).toLowerCase();
    return t === term ? 0 : t.startsWith(term) ? 1 : t.includes(term) ? 2 : 3;
  }
  const list = useMemo(
    () =>
      notes
        .filter(
          (n) =>
            (!dialog.group || inGroup(n.group, dialog.group)) &&
            (!term || (n.text + " " + n.group).toLowerCase().includes(term)),
        )
        .sort((a, b) => (term ? rank(a) - rank(b) : 0) || b.updated - a.updated),
    [notes, term, dialog.group],
  );
  const start = Math.max(0, Math.floor(scroll / 39) - 8);
  function onKey(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (list.length) go(list[cursor].id);
      else create(query.trim(), dialog.group);
      return;
    }
    if (!["ArrowDown", "ArrowUp"].includes(e.key) || !list.length) return;
    e.preventDefault();
    const next = (cursor + list.length + (e.key === "ArrowDown" ? 1 : -1)) % list.length;
    set(next);
    const el = box.current;
    if (next * 39 < el.scrollTop || (next + 1) * 39 > el.scrollTop + el.clientHeight - 12) {
      el.scrollTop = next * 39 - el.clientHeight / 2;
      setScroll(el.scrollTop);
    }
  }
  return (
    <div className="popover finder" role="dialog" aria-label="Поиск">
      <div className="row query">
        <Search size={20} />
        <input
          autoFocus
          aria-label="Поиск"
          placeholder={dialog.group ? "Поиск в папке «" + dialog.group + "»" : "Название, текст или метка"}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            set(0);
            box.current.scrollTop = 0;
            setScroll(0);
          }}
          onKeyDown={onKey}
        />
        <Button icon={X} name="Закрыть" run={hide} />
      </div>
      <div ref={box} className="results scroll" onScroll={(e) => setScroll(e.currentTarget.scrollTop)}>
        <div style={{ height: 39 * list.length, paddingTop: 39 * start }}>
          {list.slice(start, start + 25).map((p, i) => (
            <button
              type="button"
              className={"row option " + (cursor === start + i ? "current" : "")}
              key={p.id}
              onMouseMove={() => set(start + i)}
              onClick={() => go(p.id)}
            >
              <DocumentIcon note={p} size={16} />
              <span className="clip">{title(p)}</span>
              <span className="space" />
              <small className="clip" title={p.group}>
                {p.group}
              </small>
              {cursor === start + i && <CornerDownLeft size={16} />}
            </button>
          ))}
        </div>
      </div>
      <button className="row option add" onClick={() => create(query.trim(), dialog.group)}>
        <Plus size={16} />
        <span className="clip">{term ? "Создать «" + query.trim() + "»" : "Новая заметка"}</span>
        <span className="space" />
        <kbd>⌘N</kbd>
      </button>
    </div>
  );
}
const formats = [
  [Bold, "Жирный", "⌘B", commands.bold],
  [Italic, "Курсив", "⌘I", commands.italic],
  [Strikethrough, "Зачёркнутый", "⇧⌘X", commands.strike],
  [Code, "Код", "⇧⌘C", commands.inlineCode],
  [Link2, "Ссылка", "⇧⌘K", commands.link],
  [Heading2, "Подзаголовок", "", commands.heading],
  [Quote, "Цитата", "", commands.quote],
  [List, "Список", "⇧⌘8", commands.toggleBullet],
  [ListChecks, "Задача", "⌘↵", commands.toggleTask],
];
function Panel() {
  const { dialog, prefs, prefsChange, toggleSource, command, hide, save, note, open } = useDesk();
  const settings = dialog.type === "prefs";
  return (
    <section
      className="popover options scroll"
      role="dialog"
      aria-label={settings ? "Вид текста" : "Действия с заметкой"}
    >
      {settings ? (
        <>
          <div className="row option">
            <Type size={16} />
            Кегль
            <span className="space" />
            <Button
              icon={Minus}
              name="Уменьшить"
              size={15}
              disabled={prefs.size <= 13}
              run={() => prefsChange({ size: prefs.size - 1 })}
            />
            {prefs.size}
            <Button
              icon={Plus}
              name="Увеличить"
              size={15}
              disabled={prefs.size >= 24}
              run={() => prefsChange({ size: prefs.size + 1 })}
            />
          </div>
          <button
            className="row option"
            role="switch"
            aria-checked={prefs.numbers}
            onClick={() => prefsChange({ numbers: !prefs.numbers })}
          >
            Номера строк
            <span className="space" />
            {prefs.numbers && <Check size={16} />}
          </button>
          <hr />
        </>
      ) : (
        <>
          <NoteActions item={note} />
          <hr />
          {!note.kind &&
            formats.map(([Icon, name, key, run]) => (
              <button key={name} className="row option" onClick={() => command(run)}>
                <Icon size={16} />
                {name}
                <span className="space" />
                <kbd>{key}</kbd>
              </button>
            ))}
          {!note.kind && <hr />}
        </>
      )}
      {!note?.kind && (
        <button type="button" className="row option" onClick={toggleSource}>
          {prefs.source ? (
            <>
              <BookOpen size={16} />
              Живой просмотр
            </>
          ) : (
            <>
              <Braces size={16} />
              Показать исходник
            </>
          )}
          <span className="space" />
          <kbd>⌘E</kbd>
        </button>
      )}
      {!!prefs.archived.length && (
        <button className="row option" onClick={() => open({ type: "archive" })}>
          <Archive size={16} />
          Архив
        </button>
      )}
      {window.ordn && (
        <button
          type="button"
          onClick={() => {
            save();
            window.ordn.reveal();
            hide();
          }}
          className="row option"
        >
          <FolderOpen size={16} />
          Показать файлы в Finder
        </button>
      )}
    </section>
  );
}
function Overlay() {
  const { dialog, hide } = useDesk();
  const layer = useRef();
  useLayoutEffect(() => {
    const el = layer.current;
    if (!el.contains(document.activeElement)) el.focus();
  }, [dialog.type]);
  function navigate(e) {
    const arrows = e.key === "ArrowDown" || e.key === "ArrowUp";
    if (e.key !== "Tab" && !(arrows && !e.target.matches("input,select") && dialog.type !== "find")) return;
    const items = [...layer.current.querySelectorAll("button:enabled,input:enabled,select:enabled")];
    if (!items.length) return;
    e.preventDefault();
    const index = items.indexOf(document.activeElement);
    const backwards = e.shiftKey || e.key === "ArrowUp";
    const next =
      index < 0
        ? backwards
          ? items.length - 1
          : 0
        : (index + (backwards ? -1 : 1) + items.length) % items.length;
    items[next].focus();
  }
  const menu = ["prefs", "menu", "context", "math", "new", "library"].includes(dialog.type);
  const Content =
    {
      math: MathMenu,
      prefs: Panel,
      menu: Panel,
      context: ContextPanel,
      new: ContextPanel,
      library: ContextPanel,
      agents: AgentPanel,
      find: Finder,
      archive: LibraryList,
      remove: RemoveDialog,
      move: LibraryList,
      moveGroup: LibraryList,
    }[dialog.type] ?? NameDialog;
  return (
    <div
      ref={layer}
      tabIndex={-1}
      onKeyDown={navigate}
      className={
        "overlay " + (menu ? "compact" : ["remove", "agents"].includes(dialog.type) ? "confirm" : "")
      }
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) hide();
      }}
    >
      <Content key={dialog.type} />
    </div>
  );
}
function App({ initial }) {
  const api = useWorkspace(initial);
  const cache = useRef(new Map());
  const { prefs, note, editor, change, visit, pendingFocus, dialog, error } = api;
  useLayoutEffect(() => {
    for (const id of cache.current.keys()) if (!api.lookup(id)) cache.current.delete(id);
  }, [api.notes]);
  return (
    <Desk.Provider value={api}>
      <div className={"workbench" + (window.ordn ? " native" : "") + (prefs.sidebar ? "" : " collapsed")}>
        {prefs.sidebar && <Sidebar />}
        <main className="pane">
          <Toolbar />
          {error && <div className="save-error">Не сохранено. {error}</div>}
          {api.tool && <ToolBody key={api.tool === "graph" ? "graph-" + api.notes.length : api.tool} />}
          {note?.kind ? (
            !api.tool && <TypedDocument key={note.id} />
          ) : note ? (
            <div className="note-surface" hidden={!!api.tool}>
              <Editor
                openPlots={api.openPlots}
                notes={api.notes}
                note={note}
                handle={editor}
                cache={cache}
                source={prefs.source}
                numbers={prefs.numbers}
                size={prefs.size}
                change={change}
                visit={visit}
                pendingFocus={pendingFocus}
              />
              {!api.tool && <Footer />}
            </div>
          ) : (
            !api.tool && <Welcome />
          )}
        </main>
        {dialog && <Overlay />}
      </div>
    </Desk.Provider>
  );
}
const root = document.getElementById("root");
if (preview) {
  const scale = () => root.style.setProperty("--zoom", Math.min(1, root.clientWidth / 1100));
  scale();
  new ResizeObserver(scale).observe(root);
}
const renderer = createRoot(root);
async function boot() {
  try {
    let initial = initialWorkspace();
    if (window.ordn && initial.prefs.canvas?.boards?.length && !initial.prefs.canvasMigrated) {
      const { convertBoard } = await loadDrawing();
      const next = migrateBoards(initial, convertBoard);
      const result = window.ordn.patch(patchSince(initial, next));
      if (!result?.ok) throw new Error(result?.error || "Не удалось перенести холсты");
      initial = next;
    }
    if (!window.ordn) {
      const group = initial.prefs.groups[0];
      const sample = (id, kind, name) => ({
        id,
        group,
        star: false,
        updated: Date.now(),
        ...documentFields(kind, [], name),
      });
      const board = sample("board", "kanban", "План ремонта");
      board.text += `- [ ] Выбрать светильник
- [ ] Заказать образцы дуба
- [ ] Собрать палитру <!-- ordn:doing -->
- [x] Снять размеры комнаты
`;
      const canvas = sample("drawing", "canvas", "Схема студии");
      const { convertBoard } = await loadDrawing();
      canvas.drawing = convertBoard(readCanvas(undefined, initial.notes).boards[0], initial.notes);
      initial.notes.unshift(board, canvas);
      initial.prefs.tabs = ["n0", board.id, canvas.id];
      initial.prefs.activeId = board.id;
    }
    renderer.render(<App initial={initial} />);
  } catch (error) {
    renderer.render(
      <div className="load-error">
        <strong>Не удалось открыть заметки</strong>
        <p>{error.message}</p>
        <button onClick={() => window.ordn?.reveal()}>Показать папку</button>
        <button onClick={() => location.reload()}>Повторить</button>
      </div>,
    );
  }
}
boot();
