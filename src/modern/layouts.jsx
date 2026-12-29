import React, { useState, useRef, useEffect } from "react";
import {
  ArrowRightLeft,
  ArrowUpRight,
  ArrowUp,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  PanelLeft,
  Plus,
  Search,
  Star,
  Type,
  Minus,
  AlignLeft,
  Clock3,
  Maximize2,
  Minimize2,
  Command,
  SquareCheck,
  ArrowUpDown,
  X,
  ArrowLeft,
  CircleDot,
  CalendarDays,
  LayoutGrid,
  Table2,
  MessageSquare,
  CornerDownRight,
  PanelRightClose,
} from "lucide-react";
import { label, states, topics, weekdays, dateNames } from "./data";
import {
  useSpace,
  Mark,
  Button,
  Traffic,
  Brand,
  Trail,
  Actions,
  PageTitle,
  Status,
  Body,
  Tabs,
  SearchBox,
  Side,
  Rail,
  Doc,
  Cover,
} from "./ui";

function Unfold() {
  const { side } = useSpace();
  return !side ? (
    <div className="hamburger">
      <Traffic />
      <Actions show="side" />
    </div>
  ) : null;
}
function PageFrame({
  p,
  cover = false,
  compact = false,
  extra = "",
  mark = true,
  meta = true,
  expanded = false,
  children,
}) {
  const visible = (cover || p.customCover) && p.cover;
  return (
    <div key={p.id} className={"scroll-v2 fill doc-view " + extra}>
      {visible && <Cover cover={p.cover} />}
      <Doc p={p} showCover={!!visible} compact={compact} mark={mark} meta={meta} expanded={expanded}>
        {children}
      </Doc>
    </div>
  );
}
export function Tree() {
  const { active: p, pages, go, back, forward, canBack, canForward } = useSpace();
  return (
    <div className="desk spread tree-outer">
      <Side />
      <main className="stack fill">
        <div className="row top-tabs">
          <Unfold />
          <Tabs />
          <div className="flex" />
          <Actions show="find theme" />
        </div>
        <div className="stack fill main-paper">
          <div className="row subline">
            <Button i={ChevronLeft} text="Назад" onClick={back} disabled={!canBack} />
            <Button i={ChevronRight} text="Вперёд" onClick={forward} disabled={!canForward} />
            <Trail />
            <div className="flex" />
            <Actions />
          </div>
          <PageFrame p={p} expanded>
            <div className="related row">
              {pages
                .filter((n) => n.group === p.group && n.id !== p.id)
                .slice(0, 3)
                .map((n) => (
                  <button className="row" key={n.id} onClick={() => go(n.id)}>
                    <Mark p={n} />
                    {label(n)}
                    <ArrowUpRight size={14} />
                  </button>
                ))}
            </div>
          </PageFrame>
        </div>
      </main>
    </div>
  );
}
export function Prism() {
  const { active: p } = useSpace();
  return (
    <div className="desk spread prism">
      <Side history />
      <main className="stack fill">
        <div className="row topbar">
          <Unfold />
          <Trail />
          <div className="flex" />
          <Actions show="find star menu" />
        </div>
        <PageFrame p={p} cover />
      </main>
    </div>
  );
}
export function Pair() {
  const { active, partner, go, swap, choosePartner, pages } = useSpace();
  const other = pages.find((n) => n.id === partner);
  return (
    <div className="desk stack pair">
      <div className="row topbar">
        <Traffic />
        <Brand />
        <span className="flex" />
        <button className="row switchpair" onClick={swap}>
          <ArrowRightLeft size={16} />
          Поменять местами
        </button>
        <span className="flex" />
        <Actions show="find new" />
      </div>
      <div className="spread">
        <Rail />
        {[active, other].map((p, i) => (
          <div className="half stack fill" key={i}>
            <div className="row column-title">
              <Mark p={p} />
              <select
                aria-label={i ? "Правая страница" : "Левая страница"}
                value={p.id}
                onChange={(e) => (i ? choosePartner(+e.target.value) : go(+e.target.value))}
              >
                {pages.map((n) => (
                  <option key={n.id} value={n.id}>
                    {label(n)}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} />
              <span className="flex" />
              <Actions show="star" p={p} />
            </div>
            <PageFrame p={p} compact mark={false} />
          </div>
        ))}
      </div>
    </div>
  );
}
export function Register() {
  const { active, go, pages, create, showPage, setShowPage } = useSpace();
  const [filter, set] = useState(-1),
    [reverse, order] = useState(false);
  const chosen = pages.filter((p) =>
    filter === -1 ? p.group !== 3 || p.id === active.id : p.status === filter,
  );
  if (reverse) chosen.reverse();
  return (
    <div className="desk stack register">
      <div className="row topbar">
        <Traffic />
        <Tabs small />
        <div className="flex" />
        <Actions show="find new theme" />
      </div>
      <div className="spread">
        <main className="stack fill library-list">
          <div className="row list-title">
            <Table2 size={26} />
            <h1>Страницы</h1>
            <span className="flex" />
            <button className="plain-btn row" onClick={() => create()}>
              <Plus size={16} />
              Создать
            </button>
          </div>
          <div className="row subsets">
            {["Все", ...states].map((s, i) => (
              <button key={i} aria-pressed={filter === i - 1} onClick={() => set(i - 1)}>
                {s}
              </button>
            ))}
            <span className="flex" />
            <Button i={ArrowUpDown} text="Поменять порядок" onClick={() => order(!reverse)} />
          </div>
          <div className="scroll-v2 fill tablelist" role="table">
            <div className="table-line tbl-captions" role="row">
              <span>
                <Type />
                Название
              </span>
              <span>
                <CircleDot />
                Статус
              </span>
              <span>
                <Clock3 />
                Изменено
              </span>
            </div>
            {chosen.map((p) => (
              <button
                key={p.id}
                className={"table-line " + (p.id === active.id && showPage ? "selected" : "")}
                onClick={() => go(p.id)}
              >
                <span>
                  <Mark p={p} />
                  <b className="truncate">{label(p)}</b>
                </span>
                <Status p={p} read />
                <span>{p.updated}</span>
              </button>
            ))}
            <button className="new-row row" onClick={() => create()}>
              <Plus size={17} />
              Новая страница
            </button>
          </div>
        </main>
        {showPage && (
          <aside className="stack sheet">
            <div className="row sheet-top">
              <Button text="Закрыть страницу" i={PanelRightClose} onClick={() => setShowPage(false)} />
              <div className="flex" />
              <Actions />
            </div>
            <PageFrame p={active} compact expanded />
          </aside>
        )}
      </div>
    </div>
  );
}
export function Canvas() {
  const { active: p, find } = useSpace();
  const [size, resize] = useState(19),
    [wide, widen] = useState(false);
  return (
    <div className="desk stack canvas">
      <div className="row topbar">
        <Traffic />
        <Button text="Страницы" i={PanelLeft} onClick={() => find()} />
        <div className="flex" />
        <Trail />
        <div className="flex" />
        <Actions show="find star menu" />
      </div>
      <div
        className={"scroll-v2 fill canvas-scroll " + (wide ? "wide" : "")}
        key={p.id}
        style={{ "--fs": size + "px", "--h2": size + 6 + "px" }}
      >
        <Cover cover={p.cover || "ink"} />
        <Doc p={p} mark={false} meta={false} />
      </div>
      <div className="row formatbar">
        <Button i={Minus} text="Уменьшить шрифт" disabled={size <= 15} onClick={() => resize(size - 1)} />
        <span>Aa</span>
        <Button i={Plus} text="Увеличить шрифт" disabled={size >= 26} onClick={() => resize(size + 1)} />
        <i />
        <Button
          i={wide ? Minimize2 : Maximize2}
          text={wide ? "Узкая колонка" : "Широкая колонка"}
          onClick={() => widen(!wide)}
        />
        <i />
        <Actions show="theme" />
      </div>
    </div>
  );
}
export function Chapters() {
  const { active: p, pages, go, side } = useSpace();
  const [cur, set] = useState(0);
  const box = useRef();
  const chapters = p.body
    .split("\n")
    .filter((l) => l.startsWith("## "))
    .map((l) => l.slice(3));
  const rows = () => [...box.current.querySelectorAll("[data-kind=heading]")];
  function jump(i) {
    if (i === 0) box.current.scrollTop = 0;
    else rows()[i - 1]?.scrollIntoView({ block: "start" });
    set(i);
  }
  useEffect(() => {
    set(0);
  }, [p.id]);
  return (
    <div className="desk stack chapters">
      <div className="row topbar">
        <Traffic />
        <Actions show="side" />
        <Tabs small />
        <span className="flex" />
        <Actions show="find star menu" />
      </div>
      <div className="spread">
        {side && (
          <aside className="stack toc">
            <div className="row toclabel">
              <AlignLeft size={17} />
              Оглавление
            </div>
            <nav className="scroll-v2 fill">
              {[label(p), ...chapters].map((s, i) => (
                <button key={i} className={"row " + (i === cur ? "current" : "")} onClick={() => jump(i)}>
                  <small>{(i + 1).toString().padStart(2, "0")}</small>
                  <span className="truncate">{s || "Подзаголовок"}</span>
                </button>
              ))}
            </nav>
            <div className="row toclabel">
              <CornerDownRight size={16} />В этом разделе
            </div>
            {pages
              .filter((n) => n.group === p.group && n.id !== p.id)
              .slice(0, 3)
              .map((n) => (
                <button key={n.id} className="row chapterlink" onClick={() => go(n.id)}>
                  <Mark p={n} />
                  <span className="truncate">{label(n)}</span>
                </button>
              ))}
          </aside>
        )}
        <div
          className="scroll-v2 fill longread"
          key={p.id}
          ref={box}
          onScroll={() => {
            const lines = rows();
            const top = box.current.getBoundingClientRect().top;
            const count = lines.filter((el) => el.getBoundingClientRect().top <= top + 32).length;
            set(count);
          }}
        >
          {p.customCover && <Cover cover={p.cover} />}
          <article className="page-content">
            <div className="row byline">
              <Mark p={p} />
              {topics[p.group]}
              <span />
              {p.updated}
            </div>
            <PageTitle p={p} />
            <Body p={p} />
          </article>
        </div>
      </div>
    </div>
  );
}
export function Rhythm() {
  const { active: p, pages, go, mutate } = useSpace();
  const [text, write] = useState(""),
    [task, toggle] = useState(false);
  const scroll = useRef(null);
  const days = pages.filter((n) => n.day !== undefined).sort((a, b) => a.day - b.day);
  const send = () => {
    if (!text.trim()) return;
    mutate(p, { body: [p.body, (task ? "- [ ] " : "") + text.trim()].join("\n") });
    write("");
    requestAnimationFrame(() => {
      if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
    });
  };
  return (
    <div className="desk stack rhythm">
      <div className="row topbar">
        <Traffic />
        <div className="row diary-title">
          <CalendarDays size={18} />
          Дневник
        </div>
        <div className="flex" />
        <Actions show="find new star menu" />
      </div>
      <div className="week-content">
        <div className="row week">
          {days.map((d) => (
            <button key={d.id} aria-pressed={p.id === d.id} onClick={() => go(d.id)}>
              <small>{weekdays[d.day]}</small>
              <b>{14 + d.day}</b>
              <i />
            </button>
          ))}
        </div>
      </div>
      <div key={p.id} ref={scroll} className="scroll-v2 fill">
        <article className="page-content">
          <div className="row day-caption">
            <PageTitle p={p} />
            {p.day != null && <span>{dateNames[p.day]}</span>}
          </div>
          <Body p={p} />
        </article>
      </div>
      <div className="row quick-v2">
        <Button
          i={task ? SquareCheck : Plus}
          cls={task ? "taskmode" : ""}
          text={task ? "Добавить обычный текст" : "Добавить задачу"}
          onClick={() => toggle(!task)}
        />
        <input
          aria-label="Быстрая запись"
          placeholder={task ? "Новая задача…" : "Записать мысль…"}
          value={text}
          onChange={(e) => write(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") send();
          }}
        />
        <kbd>↵</kbd>
        <Button i={ArrowUp} text="Добавить" disabled={!text.trim()} onClick={send} />
      </div>
    </div>
  );
}
export function Shelf() {
  const { active: p, pages, go, find, create, showPage, setShowPage, recent } = useSpace();
  const [scope, set] = useState(-1);
  const items = recent
    .map((id) => pages.find((n) => n.id === id))
    .filter((n) => (scope < 0 ? n.group !== 3 : n.group === scope));
  const favs = pages.filter((n) => n.star);
  return (
    <div className="desk stack shelf">
      <div className="row topbar">
        <Traffic />
        <Brand />
        <div className="flex" />
        <SearchBox />
        <Actions show="new theme" />
      </div>
      <div className="spread">
        <div className="stack shelf-side">
          <button
            className={"row " + (scope === -1 && !showPage ? "on" : "")}
            onClick={() => {
              setShowPage(false);
              set(-1);
            }}
          >
            <LayoutGrid size={17} />
            Главная
          </button>
          <button className="row" onClick={() => find("pinned")}>
            <Star size={17} />
            Закреплённые
          </button>
          <div className="s-caption">Коллекции</div>
          {topics.map((t, i) => (
            <button
              className={"row " + (scope === i && !showPage ? "on" : "")}
              key={i}
              onClick={() => {
                setShowPage(false);
                set(i);
              }}
            >
              <i />
              {t}
            </button>
          ))}
          <div className="flex" />
          <button className="row" onClick={() => create()}>
            <Plus size={17} />
            Новая страница
          </button>
        </div>
        {!showPage ? (
          <div className="scroll-v2 fill shelf-main">
            <h1>{scope === -1 ? "Мои страницы" : topics[scope]}</h1>
            {scope < 0 && favs.length > 0 && (
              <>
                <h3 className="row">
                  <Star size={16} />
                  Закреплённые
                </h3>
                <div className="pinned-docs">
                  {favs.map((n) => (
                    <button key={n.id} onClick={() => go(n.id)}>
                      <Cover cover={n.cover} />
                      <Mark hero p={n} />
                      <b className="truncate">{label(n)}</b>
                    </button>
                  ))}
                </div>
              </>
            )}
            <h3 className="row">
              <Clock3 size={16} />
              Недавние
            </h3>
            {items.map((n) => (
              <div className="row shelf-item" key={n.id}>
                <button className="row fill" onClick={() => go(n.id)}>
                  <Mark p={n} size={19} />
                  <b className="truncate">{label(n)}</b>
                  <span>{n.id === 0 ? "Проекты" : topics[n.group]}</span>
                  <small>{n.updated}</small>
                </button>
                <Actions p={n} show="star" />
              </div>
            ))}
          </div>
        ) : (
          <main className="stack fill">
            <div className="row subline">
              <Button i={ArrowLeft} text="К списку" onClick={() => setShowPage(false)} />
              <Trail />
              <div className="flex" />
              <Actions />
            </div>
            <PageFrame p={p} cover />
          </main>
        )}
      </div>
    </div>
  );
}
export function Margins() {
  const { active: p, mutate, side, setSide } = useSpace();
  const lines = p.body.split("\n");
  const [line, set] = useState(0),
    [msg, enter] = useState("");
  const box = useRef(null);
  const threads = p.threads || [];
  function jump(i) {
    set(i);
    box.current?.querySelectorAll(".mb-row")[i]?.scrollIntoView({ block: "nearest" });
  }
  function send() {
    if (!msg.trim()) return;
    mutate(p, { threads: [...threads, { line, text: msg.trim(), time: "только что" }] });
    enter("");
    requestAnimationFrame(() => {
      const node = box.current?.querySelector(".threads");
      if (node) node.scrollTop = node.scrollHeight;
    });
  }
  return (
    <div className="desk stack margins" ref={box}>
      <div className="row topbar">
        <Traffic />
        <Tabs small />
        <div className="flex" />
        <Actions show="find star menu" />
        <button className={"row notes-toggle " + (side ? "here" : "")} onClick={() => setSide(!side)}>
          <MessageSquare size={16} />
          Пометки {threads.length || ""}
        </button>
      </div>
      <div className="spread">
        <div
          className="fill scroll-v2 marginpage"
          key={p.id}
          onClick={(e) => {
            const target = e.target.closest(".mb-row");
            if (!target) return;
            set([...target.parentNode.children].indexOf(target));
            setSide(true);
          }}
        >
          <article className="page-content" data-line={line}>
            <Trail />
            <PageTitle p={p} />
            <Body p={p} highlight={line} selectLine={set} />
          </article>
        </div>
        {side && (
          <aside className="stack marginaside">
            <div className="row commenthead">
              На полях
              <div className="flex" />
              <Button i={X} text="Скрыть пометки" onClick={() => setSide(false)} />
            </div>
            <div className="fill threads scroll-v2">
              {!threads.length && <p>Выбери абзац слева и добавь к нему пометку.</p>}
              {threads.map((t, i) => (
                <button
                  key={i}
                  className={"thread " + (t.line === line ? "current" : "")}
                  onClick={() => jump(Math.min(t.line, lines.length - 1))}
                >
                  <div className="row">
                    <span className="avatar">И</span>
                    <b>Илья</b>
                    <time>{t.time}</time>
                  </div>
                  <blockquote>{lines[t.line]?.replace(/^## /, "") || "Фрагмент изменён"}</blockquote>
                  <div>{t.text}</div>
                </button>
              ))}
            </div>
            <div className="compose-v2">
              <textarea
                rows={2}
                placeholder="Оставить пометку…"
                aria-label="Текст пометки"
                value={msg}
                onChange={(e) => enter(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send();
                }}
              />
              <div className="row">
                <small>Блок {line + 1}</small>
                <div className="flex" />
                <kbd>⌘ ↵</kbd>
                <Button i={ArrowUp} disabled={!msg.trim()} text="Добавить пометку" onClick={send} />
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
function Commands() {
  const { active: p, create, find, pages, go } = useSpace();
  return (
    <div className="desk stack cmd-desk">
      <div className="row topbar">
        <Traffic />
        <Brand />
        <span className="flex" />
        <button className="row keybutton" onClick={() => find()}>
          <Search size={16} />
          Куда перейти?<kbd>⌘ K</kbd>
        </button>
        <span className="flex" />
        <Actions show="new star menu" />
      </div>
      <div className="spread">
        <Rail />
        <main className="fill stack">
          <PageFrame p={p} expanded />
          <div className="row shortcuts">
            <button className="row" onClick={() => find()}>
              <Command size={15} />
              Команды<kbd>⌘ K</kbd>
            </button>
            <button className="row" onClick={() => create()}>
              Создать<kbd>⌘ N</kbd>
            </button>
            <div className="flex" />
            {pages
              .filter((n) => n.star && n.id !== p.id)
              .slice(0, 3)
              .map((n) => (
                <button key={n.id} className="row" onClick={() => go(n.id)}>
                  <Mark p={n} size={15} />
                  {label(n)}
                </button>
              ))}
          </div>
        </main>
      </div>
    </div>
  );
}
export const views = [Tree, Prism, Pair, Register, Canvas, Commands, Chapters, Rhythm, Shelf, Margins];
