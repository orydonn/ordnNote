import React, { useState, useEffect } from "react";
import {
  Plus,
  Star,
  CalendarDays,
  ChevronRight,
  Feather,
  Folder,
  FolderOpen,
  Files,
  PanelLeftClose,
  PanelLeftOpen,
  Minus,
  List,
  SquarePen,
} from "lucide-react";
import { folders, date, caption, count, plural } from "./data";
import {
  useNotes,
  NoteIcon,
  folderIcons,
  Dots,
  Art,
  Btn,
  Tools,
  SearchBar,
  Title,
  Text,
  Meta,
} from "./shared";
export function Studio() {
  const { active: n, all, select, create, find } = useNotes();
  const [collapsed, fold] = useState(false),
    [folder, expand] = useState(n.folder);
  const [openIds, setOpen] = useState(() =>
    [n, ...all.filter((k) => k.id !== n.id && k.starred)].slice(0, 3).map((k) => k.id),
  );
  useEffect(() => {
    expand(n.folder);
    setOpen((ids) => (ids.includes(n.id) ? ids : [...ids.slice(-2), n.id]));
  }, [n.id, n.folder]);
  const tabs = openIds.map((id) => all.find((k) => k.id === id));
  return (
    <div className="studio split">
      {!collapsed && (
        <aside>
          <header>
            <Dots />
            <span className="stretch" />
            <Btn icon={PanelLeftClose} label="Скрыть папки" onClick={() => fold(true)} />
          </header>
          <div className="studioBrand">
            <span className="brandIcon" />
            ordnNote
          </div>
          <SearchBar />
          <nav className="scroll">
            <button onClick={() => find(true)} className="sidehead">
              Избранное
              <ChevronRight size={14} />
            </button>
            {all
              .filter((k) => k.starred)
              .map((k) => (
                <button
                  key={k.id}
                  onClick={() => select(k)}
                  className={"sideItem " + (k.id === n.id ? "current" : "")}
                >
                  <NoteIcon size={17} n={k} />
                  <span>{k.title}</span>
                </button>
              ))}
            <div className="sidehead">Папки</div>
            {folders.map((f, i) => {
              const list = all.filter((k) => k.folder === i),
                open = folder === i;
              return (
                <React.Fragment key={f}>
                  <button className="sideItem" onClick={() => expand(open ? -1 : i)}>
                    {open ? <FolderOpen size={18} /> : <Folder size={18} />}
                    <span>{f}</span>
                    <small>{list.length}</small>
                  </button>
                  {open && (
                    <div className="branch">
                      {list.map((k) => (
                        <button className={k.id === n.id ? "here" : ""} key={k.id} onClick={() => select(k)}>
                          {k.title}
                        </button>
                      ))}
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
          <button className="addline" onClick={() => create()}>
            <Plus size={19} />
            Новая заметка<kbd>⌘ N</kbd>
          </button>
        </aside>
      )}
      <main>
        <header>
          {collapsed && (
            <>
              <Dots />
              <Btn icon={PanelLeftOpen} label="Показать папки" onClick={() => fold(false)} />
            </>
          )}
          {tabs.map((k) => (
            <button
              key={k.id}
              className={"studioTab " + (n.id === k.id ? "top" : "")}
              onClick={() => select(k)}
            >
              <NoteIcon n={k} size={16} />
              <span>{k.title}</span>
            </button>
          ))}
          <Btn label="Новая заметка" icon={Plus} onClick={() => create()} />
          <span className="stretch" />
          <Tools actions="star edit" />
        </header>
        <div className="scroll">
          <article key={n.id}>
            <Title n={n} />
            <Meta n={n} />
            <Art n={n} />
            <Text n={n} />
          </article>
        </div>
      </main>
    </div>
  );
}
export function Focus() {
  const { active: n, find } = useNotes();
  const [size, resize] = useState(0);
  return (
    <div className="focus stack">
      <header>
        <Dots />
        <Btn icon={List} label="Открыть список" onClick={() => find()} />
        <span className="stretch" />
        <Tools actions="search new edit" />
      </header>
      <div className="scroll" key={n.id}>
        <article style={{ "--reading": 21 + size + "px" }}>
          <div className="folio">
            <Feather size={20} />
            {folders[n.folder]}
            <i />
            {date(n)} 2026
          </div>
          <Title n={n} />
          <Text n={n} />
          <Art n={n} />
        </article>
      </div>
      <footer>
        <span>{plural(count(n.body), ["слово", "слова", "слов"])}</span>
        <div className="fontbar">
          <Btn icon={Minus} label="Уменьшить шрифт" disabled={size <= -4} onClick={() => resize(size - 2)} />
          Аа
          <Btn icon={Plus} label="Увеличить шрифт" disabled={size >= 8} onClick={() => resize(size + 2)} />
        </div>
        <span>{Math.max(1, Math.ceil(count(n.body) / 200))} мин чтения</span>
      </footer>
    </div>
  );
}
export function Index() {
  const { active: n, all, select, create } = useNotes();
  const [filter, set] = useState(-1);
  const groups = ["Все заметки", "Избранное", ...folders];
  const result = (i) => all.filter((k) => i === -1 || (i === -2 ? k.starred : k.folder === i));
  const options = [-1, -2, 0, 1, 2, 3],
    scope = !result(filter).includes(n) ? -1 : filter;
  const list = result(scope);
  const choose = (i) => {
    set(i);
    select(result(i)[0]);
  };
  return (
    <div className="index split">
      <aside>
        <header>
          <Dots />
        </header>
        <div className="owner">
          <span className="brandIcon" />
          ordnNote
        </div>
        {options.map((i, j) => {
          const Icon = [Files, Star, ...folderIcons][j];
          return (
            <React.Fragment key={i}>
              {i === 0 && <div className="sidehead">Папки</div>}
              <button
                disabled={!result(i).length}
                className={"sideItem " + (i === scope ? "chosen" : "")}
                onClick={() => choose(i)}
              >
                <Icon size={17} />
                <span>{groups[j]}</span>
                <small>{result(i).length}</small>
              </button>
            </React.Fragment>
          );
        })}
        <span className="stretch" />
        <button className="indexadd" onClick={() => create(scope >= 0 ? scope : n.folder)}>
          <SquarePen size={18} />
          Новая заметка
        </button>
      </aside>
      <section className="middle">
        <h2>{groups[options.indexOf(scope)]}</h2>
        <SearchBar text="Найти" />
        <nav key={scope} className="scroll">
          {list.map((k) => (
            <button key={k.id} className={k.id === n.id ? "chosen" : ""} onClick={() => select(k)}>
              <b>{k.title}</b>
              <small>{caption(k)}</small>
              <span>
                {date(k)}
                {k.starred && <Star size={13} fill="currentColor" />}
              </span>
            </button>
          ))}
        </nav>
      </section>
      <main>
        <header>
          <span>{folders[n.folder]}</span>
          <ChevronRight size={15} />
          <span>#{n.tag}</span>
          <div className="stretch" />
          <Tools actions="star edit" />
        </header>
        <article key={n.id} className="scroll">
          <Title n={n} />
          <Art n={n} />
          <Text n={n} />
        </article>
      </main>
    </div>
  );
}
export function Calendar() {
  const { active: n, all, select, create } = useNotes();
  const days = [...new Set(all.map((k) => k.day))].sort((a, b) => b - a);
  const show = all.filter((k) => k.day === n.day);
  return (
    <div className="cal split">
      <aside>
        <header>
          <Dots />
          <div className="stretch" />
          <Tools actions="search new" />
        </header>
        <h2>
          Октябрь <span>2026</span>
        </h2>
        <div className="month">
          {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((d) => (
            <span key={d}>{d}</span>
          ))}
          {Array.from({ length: 35 }, (_, i) => i - 2).map((d) =>
            d < 1 || d > 31 ? (
              <i key={d} />
            ) : (
              <button
                key={d}
                disabled={!days.includes(d)}
                className={d === n.day ? "sel" : ""}
                onClick={() => select(all.find((k) => k.day === d))}
              >
                {d}
              </button>
            ),
          )}
        </div>
        <h4>Дни с записями</h4>
        <nav className="scroll">
          {days.map((day) => (
            <button
              className={day === n.day ? "sel" : ""}
              key={day}
              onClick={() => select(all.find((k) => k.day === day))}
            >
              <CalendarDays size={16} />
              {day} октября<span>{all.filter((k) => k.day === day).length}</span>
            </button>
          ))}
        </nav>
      </aside>
      <main className="scroll" key={n.id}>
        <div className="dayhead">
          <div>
            <p>
              {
                ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"][
                  new Date(2026, 9, n.day).getDay()
                ]
              }
            </p>
            <h1>{date(n)}</h1>
          </div>
          <button onClick={() => create(n.folder, n.day)}>
            <Plus size={18} />
            Запись
          </button>
        </div>
        {[n, ...show.filter((k) => k.id !== n.id)].map((k) => (
          <div key={k.id} className={"timeline " + (k === n ? "expanded" : "")}>
            <time>{k.time}</time>
            {n === k ? (
              <article>
                <div className="line">
                  <Title n={k} />
                  <Tools n={k} actions="edit" />
                </div>
                <Art n={k} />
                <Text n={k} />
              </article>
            ) : (
              <button className="dayentry" onClick={() => select(k)}>
                <b>{k.title}</b>
                <span>{caption(k)}</span>
              </button>
            )}
          </div>
        ))}
      </main>
    </div>
  );
}
