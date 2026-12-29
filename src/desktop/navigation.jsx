import React, { useEffect, useState } from "react";
import {
  ArrowDownWideNarrow,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Clock3,
  FilePlus2,
  Files,
  Folder,
  FolderOpen,
  Layers,
  ListTree,
  NotebookPen,
  Pin,
  Plus,
  Search,
  Settings2,
  Star,
} from "lucide-react";
import { useDesk, Space, Line, Lights, Logo, Tool, FindButton, NewButton, SideButton } from "./ui";
import { folders, label } from "./data";
function Brand({ text }) {
  const { open } = useDesk();
  return (
    <button className="d-brand" onClick={() => open("search")}>
      <span>
        <Logo />
      </span>
      {text || "ordnNote"}
      <ChevronsUpDown size={14} />
    </button>
  );
}
function SearchField() {
  const { find } = useDesk();
  return (
    <button className="d-field" onClick={find}>
      <Search size={16} />
      Поиск
      <Space />
      <kbd>⌘ K</kbd>
    </button>
  );
}
function Add() {
  const { create } = useDesk();
  return (
    <button className="d-new" onClick={() => create()}>
      <Plus size={16} />
      Новая заметка
      <Space />
      <kbd>⌘ N</kbd>
    </button>
  );
}
function Section({ title, icon: Icon, action }) {
  return (
    <div className="d-caption">
      {Icon && <Icon size={14} />}
      {title}
      <Space />
      {action}
    </div>
  );
}
function Branch({ group }) {
  const { pages, active, index } = useDesk();
  const [expanded, toggle] = useState(active.group === group || ([1, 3, 7].includes(index) && group === 1));
  useEffect(() => {
    if (active.group === group) toggle(true);
  }, [active.id]);
  const kids = pages.filter((p) => p.group === group),
    Arrow = expanded ? ChevronDown : ChevronRight;
  const FolderIcon = expanded ? FolderOpen : Folder;
  return (
    <div
      className={"d-branch" + (expanded ? " opened" : "")}
      style={{ "--folder": ["#f3a156", "#79a9f6", "#b392ed", "#5cc6ab", "#f17e8e"][group] }}
    >
      <button className="d-line d-parent" onClick={() => toggle(!expanded)} aria-expanded={expanded}>
        <Arrow size={14} />
        <FolderIcon size={16} />
        <span className="d-clip">{folders[group]}</span>
        {[1, 8].includes(index) && <small>{kids.length}</small>}
      </button>
      {expanded && (
        <div className="d-kids">
          {kids.map((p) => (
            <Line
              key={p.id}
              p={p}
              plain={[1, 7].includes(index)}
              tail={index === 3 ? <small>{p.time}</small> : null}
            />
          ))}
        </div>
      )}
    </div>
  );
}
function Tree() {
  return folders.map((f, i) => <Branch group={i} key={f} />);
}
function Foot() {
  const { open } = useDesk();
  return (
    <div className="d-foot">
      <button className="d-account" onClick={() => open("search")}>
        <span>И</span>Илья
        <ChevronDown size={13} />
      </button>
      <Space />
      <Tool name="Настройки вида" icon={Settings2} run={() => open("font")} />
    </div>
  );
}
export function Rail() {
  const { index, open, side, show, find, inspector, inspect } = useDesk();
  return (
    <nav className="d-rail">
      <Lights />
      <Tool
        icon={index === 2 ? NotebookPen : Files}
        name="Заметки"
        size={20}
        aria-pressed={index === 2 && side}
        run={() => (index === 2 ? show(!side) : open("folder"))}
      />
      <Tool icon={Search} name="Поиск" size={20} run={find} />
      <Tool icon={Star} name="Избранное" size={20} run={() => open("favorites")} />
      <Tool
        icon={index === 9 ? Layers : ListTree}
        name="Панель заметки"
        size={20}
        aria-pressed={inspector}
        run={() => inspect(!inspector)}
      />
      <Space />
      {index !== 2 && <NewButton />}
      <Tool name="Настройки вида" icon={Settings2} size={19} run={() => open("font")} />
    </nav>
  );
}
function CardList() {
  const { pages, active, go } = useDesk();
  const [sort, order] = useState(false);
  const sorted = sort ? [...pages].sort((a, b) => a.title.localeCompare(b.title, "ru")) : pages;
  return (
    <aside className="d-side d-list">
      <div className="d-list-head">
        Заметки
        <Space />
        <Tool
          name="Сортировка по названию"
          icon={ArrowDownWideNarrow}
          aria-pressed={sort}
          run={() => order(!sort)}
        />
        <NewButton />
      </div>
      <SearchField />
      <div className="d-scroll d-grow">
        {[true, false].map((flag) => (
          <React.Fragment key={String(flag)}>
            <Section icon={flag ? Pin : Clock3} title={flag ? "Закреплённые" : "Остальные"} />
            {sorted
              .filter((p) => p.star === flag)
              .map((p) => (
                <button
                  key={p.id}
                  onClick={() => go(p.id)}
                  className="d-preview"
                  data-selected={active === p}
                >
                  <span>
                    <b className="d-clip">{label(p)}</b>
                    <Space />
                    <small>{p.time}</small>
                  </span>
                  <span className="d-blurb">{p.body.split("\n")[0] || "Пустая заметка"}</span>
                </button>
              ))}
          </React.Fragment>
        ))}
      </div>
    </aside>
  );
}
function JournalList() {
  const { pages, active, go } = useDesk();
  return (
    <aside className="d-side d-journal">
      <div className="d-side-top">
        <Lights />
        <Space />
        <SideButton />
      </div>
      <Brand />
      <SearchField />
      <div className="d-scroll d-grow">
        {["Сегодня", "Вчера и ранее"].map((name, i) => (
          <React.Fragment key={name}>
            <Section title={name} />
            {pages
              .filter((p) => Number(!(p.time.includes(":") || p.time === "Сейчас")) === i)
              .map((p) => (
                <button
                  key={p.id}
                  onClick={() => go(p.id)}
                  className="d-booklink"
                  data-selected={active === p}
                >
                  <span className="d-clip">{label(p)}</span>
                  <small className="d-clip">{p.body.split("\n")[0]}</small>
                </button>
              ))}
          </React.Fragment>
        ))}
      </div>
      <Add />
    </aside>
  );
}
export function Side() {
  const { pages, index, side, create, active, open } = useDesk();
  if (!side || [5, 9].includes(index)) return null;
  if (index === 2) return <CardList />;
  if (index === 4) return <JournalList />;
  const pro = index === 1 || index === 7;
  return (
    <aside className="d-side">
      <div className="d-side-top">
        <Lights />
        <Space />
        {index === 3 && <FindButton />}
        <SideButton />
        {[3, 8].includes(index) && <NewButton />}
      </div>
      {pro ? (
        <div className="d-folder-top">
          <Brand />
          <Space />
          <FindButton />
        </div>
      ) : index === 3 ? (
        <div className="d-scope">
          <Brand />
          <Space />
        </div>
      ) : (
        <>
          <Brand />
          <SearchField />
        </>
      )}
      <div className="d-scroll d-grow">
        {[0, 6, 8].includes(index) && (
          <>
            <Section
              title="Избранное"
              action={<Tool name="Избранное" icon={Star} size={14} run={() => open("favorites")} />}
            />
            {pages
              .filter((p) => p.star)
              .map((p) => (
                <Line key={p.id} p={p} cls="d-favorite" />
              ))}
          </>
        )}
        {index === 3 && (
          <>
            <Section title="Закреплено" icon={Pin} />
            {pages
              .filter((p) => p.star && p !== active)
              .map((p) => (
                <Line p={p} key={p.id} tail={<small>{p.time}</small>} />
              ))}
          </>
        )}
        <Section
          title={pro ? "Файлы" : index === 3 ? "Проекты" : "Папки"}
          action={pro ? <Tool icon={FilePlus2} size={15} name="Новый файл" run={() => create()} /> : null}
        />
        <Tree />
      </div>
      {index === 0 || index === 6 ? <Add /> : <Foot />}
    </aside>
  );
}
