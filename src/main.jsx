import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ChevronLeft, ChevronRight, LayoutGrid, Heart, ArrowLeft, Expand, Shrink } from "lucide-react";
import { notes, designs, pad } from "./data";
import { Session, Btn, Dialog } from "./shared";
import { Studio, Focus, Index, Calendar } from "./reading";
import { Table, Album, Feed } from "./collection";
import { Markdown, Graph, Scenery } from "./special";
const views = [Studio, Focus, Index, Calendar, Table, Album, Markdown, Graph, Feed, Scenery];
const embedded = window.__inline;
function Screen({ index, mini = false, context }) {
  const node = useRef(null);
  const Layout = views[index];
  useLayoutEffect(() => {
    const box = node.current;
    const fit = () =>
      (box.firstElementChild.style.transform = "scale(" + box.getBoundingClientRect().width / 1100 + ")");
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={node} className={"screen " + (mini ? "mini" : "")} inert={mini} aria-hidden={mini || undefined}>
      <div className="window">
        <Session.Provider value={{ ...context, mini, design: index }}>
          <Layout key={index === 6 ? context.active.id : index} />
          {!mini && context.modal && (
            <Dialog key={context.modal.note?.id ?? "find"} state={context.modal} close={context.close} />
          )}
        </Session.Provider>
      </div>
    </div>
  );
}
const Thumb = React.memo(({ index }) => (
  <Screen mini index={index} context={{ all: notes, active: notes[0] }} />
));
function Gallery() {
  const [design, setDesign] = useState(0),
    [overview, show] = useState(embedded),
    [saved, like] = useState([]),
    [only, filter] = useState(false);
  const [all, setAll] = useState(notes),
    [id, setId] = useState(0),
    [modal, pop] = useState(null),
    [zoom, scale] = useState(false);
  const active = all.find((n) => n.id === id) || all[0];
  const add = (folder = active.folder, day = 18) => ({
    id: Math.max(...all.map((n) => n.id)) + 1,
    title: "",
    body: "",
    tag: "Заметки",
    folder,
    day,
    time: new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }),
  });
  const save = (n) => {
    setAll((list) =>
      list.some((k) => k.id === n.id) ? list.map((k) => (k.id === n.id ? n : k)) : [n, ...list],
    );
    setId(n.id);
    pop(null);
  };
  const ctx = {
    all,
    active,
    modal,
    save,
    design,
    select: (n) => setId(n.id),
    close: () => pop(null),
    find: (starred = false) => pop({ starred }),
    create: (f, d) => pop({ note: add(f, d), fresh: true }),
    openEditor: (n) => pop({ note: n }),
    update: (n, changes) => setAll((list) => list.map((k) => (k.id === n.id ? { ...k, ...changes } : k))),
    quick: (t, tag) => {
      const [first, ...rest] = t.split("\n");
      save({
        ...add(),
        title: first.slice(0, 68),
        body: [first.slice(68), ...rest].filter(Boolean).join("\n"),
        tag: tag || "Заметки",
      });
    },
  };
  const open = (i) => {
    setDesign((i + 10) % 10);
    show(false);
    pop(null);
    scale(false);
  };
  const toggle = (i) => {
    if (saved.includes(i)) {
      if (saved.length === 1) filter(false);
      like(saved.filter((v) => v !== i));
    } else like([...saved, i]);
  };
  useEffect(() => {
    const hot = (e) => {
      if (modal || e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey) {
        if (["KeyN", "KeyK"].includes(e.code) && !overview) {
          e.preventDefault();
          e.code === "KeyN" ? ctx.create() : ctx.find();
        }
        return;
      }
      if (e.target.closest("input,textarea,select,[contenteditable]")) {
        if (e.key === "Escape") e.target.blur();
        return;
      }
      if (e.key === "Escape") {
        show(false);
        scale(false);
      }
      if (!overview && ["ArrowRight", "ArrowLeft"].includes(e.key)) {
        e.preventDefault();
        open(design + (e.key === "ArrowRight" ? 1 : -1));
      }
      if (/^[0-9]$/.test(e.key)) open(Number(e.key) - 1);
    };
    document.addEventListener("keydown", hot);
    return () => document.removeEventListener("keydown", hot);
  });
  const shell = useRef(null);
  useLayoutEffect(() => {
    if (embedded) return;
    const measure = () =>
      shell.current.style.setProperty(
        "--max",
        Math.min(1330, Math.max(740, ((window.innerHeight - 208) * 1100) / 684)) + "px",
      );
    window.addEventListener("resize", measure);
    measure();
    return () => window.removeEventListener("resize", measure);
  }, []);
  const heart = (i) => (
    <Btn
      label={saved.includes(i) ? "Убрать из подборки" : "Оставить для сравнения"}
      className={"pick " + (saved.includes(i) ? "liked" : "")}
      icon={Heart}
      onClick={() => toggle(i)}
      aria-pressed={saved.includes(i)}
    />
  );
  return (
    <div
      className={"gallery " + (embedded ? "inline" : "standalone") + (overview ? " gridmode" : "")}
      ref={shell}
    >
      {!overview ? (
        <>
          <div className="bar">
            <Btn
              label="Предыдущий вариант (←)"
              className="back"
              icon={ChevronLeft}
              onClick={() => open(design - 1)}
            />
            <Btn label="Следующий вариант (→)" icon={ChevronRight} onClick={() => open(design + 1)} />
            <div className="name" aria-live="polite">
              <small>{pad(design + 1)}</small>
              <b>{designs[design][0]}</b>
            </div>
            <span className="stretch" />
            <Btn
              label={zoom ? "Уменьшить макет" : "Увеличить макет"}
              className="zoom"
              icon={zoom ? Shrink : Expand}
              onClick={() => scale(!zoom)}
            />
            {heart(design)}
            <button
              className="viewall"
              onClick={() => {
                show(true);
                filter(false);
              }}
            >
              <LayoutGrid size={16} />
              Все 10
            </button>
          </div>
          <div className={"viewport " + (zoom ? "magnify" : "")}>
            <Screen key={design} index={design} context={ctx} />
          </div>
          <div className="guidance">{designs[design][2]}</div>
          <div className="strip">
            {designs.map(([name], i) => (
              <button
                key={i}
                title={pad(i + 1) + " · " + name}
                aria-label={name}
                aria-pressed={design === i}
                onClick={() => open(i)}
              >
                <Thumb index={i} />
                <span>
                  {pad(i + 1)}
                  {saved.includes(i) && <Heart size={10} fill="currentColor" />}
                </span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="bar">
            <Btn label="Назад" icon={ArrowLeft} onClick={() => show(false)} />
            <div className="name">
              <b>Все варианты</b>
            </div>
            <span className="stretch" />
            <button
              className="viewall"
              disabled={!saved.length}
              aria-pressed={only}
              onClick={() => filter(!only)}
            >
              <Heart size={16} fill={only ? "currentColor" : "none"} />
              {only ? "Показать все" : "Выбранные"} ({saved.length})
            </button>
          </div>
          <div className="overview">
            {designs.map(
              ([name, detail], i) =>
                (!only || saved.includes(i)) && (
                  <section key={i}>
                    <button
                      className="preview"
                      onClick={() => open(i)}
                      aria-label={"Открыть вариант " + name}
                    >
                      <Thumb index={i} />
                      <div className="name">
                        <small>{pad(i + 1)}</small>
                        <b>{name}</b>
                      </div>
                      <div className="detail">{detail}</div>
                    </button>
                    {heart(i)}
                  </section>
                ),
            )}
          </div>
        </>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<Gallery />);
