import React from "react";
import {
  ArrowUpRight,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Ellipsis,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  ListChecks,
  BookOpen,
  PanelLeft,
  Pin,
  Plus,
  Search,
  Settings2,
  Sigma,
  Star,
  Columns3,
  PenTool,
  Waypoints,
  X,
  Link2,
  Quote,
  Clock3,
  ArrowRight,
} from "lucide-react";

// This illustration only needs the four file glyphs, without the live Markdown parser.
function DocumentIcon({ kind = "markdown" }) {
  const Icon = { markdown: FileText, kanban: Columns3, canvas: PenTool, "project-tasks": ListChecks }[kind];
  return <Icon size={15} className={"doc-icon " + kind} />;
}

function Brand() {
  return (
    <svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M3 12c0-4.9 4.1-9 9-9h3.5L9 16.8c-2.6.1-6-1.6-6-4.8Z" />
      <path d="M21 12c0 4.9-4.1 9-9 9H8.5L15 7.2c2.6-.1 6 1.6 6 4.8Z" />
    </svg>
  );
}

export const width = 1080;
export const height = 758;

const files = [
  ["Домашняя студия", "14:32"],
  ["Задачи проекта", "14:10", "project-tasks"],
  ["Свет и цвет", "13:10"],
  ["Схема комнаты", "Вчера", "canvas"],
  ["План закупок", "Вчера", "kanban"],
  ["Смета", "24 дек"],
  ["Акустика", "22 дек"],
];
const plans = [
  ["План недели", "11:05"],
  ["Личный сайт", "Вчера"],
];
const projects = [["Студия", files], ["Работа", plans], ["Личное"], ["Библиотека"]];

function Tool({ icon: Icon, size = 17, cls = "" }) {
  return (
    <button className={"tool " + cls}>
      <Icon size={size} />
    </button>
  );
}

function File({ file: [name, time, kind], selected }) {
  return (
    <div className="note-entry">
      <button className="row note-row" aria-current={selected ? "page" : undefined}>
        <DocumentIcon kind={kind} />
        <span className="clip">{name}</span>
        <time>{time}</time>
      </button>
      <Tool icon={Ellipsis} cls="entry-menu" size={16} />
    </div>
  );
}

function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="window-tools row">
        <div className="lights">
          <i />
          <i />
          <i />
        </div>
        <span className="space" />
        <Tool icon={Search} />
        <Tool icon={PanelLeft} />
        <Tool icon={Plus} size={19} />
      </div>
      <div className="row identity">
        <button className="row brand">
          <Brand />
          ordnNote
          <ChevronsUpDown size={13} />
        </button>
        <span className="space" />
        <Tool icon={Waypoints} />
      </div>
      <nav>
        <h2 className="row">
          <Pin size={14} />
          Закреплено
        </h2>
        <File file={plans[0]} />
        <File file={["Что почитать", "25 дек"]} />
        <h2 className="row">
          Проекты
          <span className="space" />
          <Tool icon={FolderPlus} size={15} />
        </h2>
        {projects.map(([group, items], i) => {
          const Direction = items ? ChevronDown : ChevronRight;
          const FolderIcon = items ? FolderOpen : Folder;
          return (
            <section className="project" key={group}>
              <div className="row group-title">
                <button className="row">
                  <Direction size={13} />
                  <FolderIcon size={16} />
                  {group}
                </button>
                <Tool cls="group-menu" size={15} icon={Ellipsis} />
                {items && <span className="file-count">{items.length}</span>}
              </div>
              {items && (
                <div className="nested">
                  {items.map((file, j) => (
                    <File key={file[0]} file={file} selected={i === 0 && j === 0} />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </nav>
      <div className="row user">
        <span>И</span>Илья
        <span className="space" />
        <Tool icon={Settings2} />
      </div>
    </aside>
  );
}

function Toolbar() {
  return (
    <>
      <header className="row bar">
        <div className="row tabs">
          {[files[0], files[1], files[3]].map(([name, , kind], i) => (
            <div key={name} className={"tab row" + (i === 0 ? " selected" : "")}>
              <button className="row">
                <DocumentIcon kind={kind} />
                <span className="clip">
                  {name}
                  {kind !== "canvas" && <span className="ext">.md</span>}
                </span>
              </button>
              <Tool icon={X} size={13} cls="close" />
            </div>
          ))}
        </div>
        <Tool icon={Plus} />
        <span className="space" />
        <Tool icon={Star} />
        <button className="tool aa">Aa</button>
        <Tool icon={Ellipsis} />
      </header>
      <div className="row crumb">
        <Tool icon={ChevronLeft} />
        <Tool icon={ChevronRight} />
        <button className="row path">
          <Folder size={14} />
          Студия
        </button>
        <ChevronRight size={13} />
        <span>Домашняя студия</span>
        <span className="space" />
        <Tool icon={Sigma} size={16} cls="math-trigger" />
      </div>
    </>
  );
}

function Footer() {
  return (
    <footer className="row status">
      <button className="row">
        <Folder size={13} />
        Студия
      </button>
      <span className="space" />
      <span className="row saved">
        <CheckCheck size={14} />
        Сохранено
      </span>
      <span className="count">107 слов</span>
      <span className="count">740 зн.</span>
      <button className="row toggle">
        <BookOpen size={15} />
        Живой просмотр
      </button>
    </footer>
  );
}

function Line({ n, cls = "", children }) {
  return (
    <div className={"cm-line " + cls} data-n={n}>
      {children || <br />}
    </div>
  );
}

function Properties() {
  return (
    <>
      <Line n={2} cls="md-meta">
        <span className="phase">
          <i />В работе
        </span>
        <span className="md-tag">#дом</span> <span className="md-tag">#интерьер</span>
        <span className="modified">
          <Clock3 size={13} />
          Сегодня в 14:32
        </span>
      </Line>
      <Line n={3} cls="md-links">
        <Link2 className="chain" size={15} />
        {["Свет и цвет", "Смета", "Акустика"].map((name, i) => (
          <span key={name} className="related">
            <span className="md-wiki">{name}</span>
            {i === 0 && (
              <span className="peek">
                <span className="row">
                  <FileText size={15} />
                  Свет и цвет
                  <span className="space" />
                  <ArrowUpRight size={16} />
                </span>
                <span>
                  Нравится сочетание светлого дуба и графита. Для стен попробую два оттенка белого, один чуть
                  теплее другого.
                </span>
                <span className="row">
                  <ListChecks size={14} />2 открытые задачи
                  <span className="space" />
                  Перейти <ArrowRight size={13} />
                </span>
              </span>
            )}
          </span>
        ))}
      </Line>
    </>
  );
}

const list = ["Снять размеры комнаты", "Заказать столешницу из дуба", "Подобрать лампу для чтения"];
function Note() {
  return (
    <div className="editor-host live numbered">
      <div className="cm-scroller">
        <div className="cm-content">
          <Line n={1} cls="md-heading md-h1">
            Домашняя студия
          </Line>
          <Properties />
          <Line n={4} />
          <Line n={5}>
            Хочу разделить комнату на <span className="md-highlight">две зоны</span>. У окна будет большой
            стол для работы, у дальней стены — кресло и стеллаж с пластинками.
          </Line>
          <Line n={6} />
          <Line n={7} cls="md-heading md-h2">
            Что осталось сделать
            <span className="completion">
              <i />1 из 3
            </span>
          </Line>
          {list.map((name, i) => (
            <Line key={name} n={8 + i} cls="md-list">
              <button className={"md-check" + (i === 1 ? " in-progress" : "")} aria-checked={i === 0} />
              <span className={i === 0 ? "md-done" : ""}>{name}</span>
              {i === 1 && <span className="working">В работе</span>}
            </Line>
          ))}
          <Line n={11} />
          <Line n={12} cls="md-heading md-h2">
            Свет и цвет
          </Line>
          <Line n={13}>
            Днём света хватит от окна. На вечер оставлю два источника тёплого света — настольную лампу и
            торшер у кресла.
          </Line>
          <Line n={14} />
          <Line n={15} cls="md-quote">
            <Quote size={17} />
            Перед заказом проверить, как образец дерева выглядит вечером.
          </Line>
          <Line n={16} />
        </div>
      </div>
    </div>
  );
}

// The same specimen is used for the full window, comparison crops and thumbnails.
export const Window = React.memo(function Window({ choices }) {
  return (
    <div className={"workbench " + choices.map((i) => "opt-" + i).join(" ")} aria-hidden="true" inert>
      <Sidebar />
      <main className="pane">
        <Toolbar />
        <div className="note-surface">
          <Note />
          <Footer />
        </div>
      </main>
    </div>
  );
});
