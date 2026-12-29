import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Heart,
  PanelTop,
  Expand,
  Shrink,
  Sun,
  Moon,
  GalleryHorizontalEnd,
} from "lucide-react";
const embedded = window.__inline;
const num = (i) => String(i + 1).padStart(2, "0");
const Thumb = React.memo(({ Screen, index, dark }) => <Screen mini index={index} dark={dark} />);
function IconBtn({ title, icon: Icon, className = "", ...rest }) {
  return (
    <button title={title} aria-label={title} className={"btn " + className} {...rest}>
      <Icon size={18} />
    </button>
  );
}
export function Gallery({ Screen, seed, directions, lab = false, desktop = false }) {
  const [prefs, configure] = useState({});
  const [pages, updatePages] = useState(seed);
  const [index, display] = useState(0),
    [overview, grid] = useState(embedded),
    [only, filter] = useState(false),
    [selected, select] = useState([]);
  const [zoom, scale] = useState(false),
    [themes, setThemes] = useState(directions.map((d) => d[4]));
  const shell = useRef();
  const allDark = themes.every(Boolean),
    allLight = themes.every((t) => !t);
  const nextMode = allDark ? "Светлые" : allLight ? "Исходные" : "Тёмные";
  const cycleThemes = () => setThemes(directions.map((d) => (allLight ? d[4] : !allDark)));
  const open = (i) => {
    display((i + 10) % 10);
    grid(false);
    filter(false);
    scale(false);
    if (!embedded) window.scrollTo(0, 0);
  };
  const toggleTheme = () => setThemes((prev) => prev.map((dark, i) => (i === index ? !dark : dark)));
  const like = (i) => {
    if (selected.length === 1 && selected.includes(i)) filter(false);
    select((prev) => (prev.includes(i) ? prev.filter((v) => v !== i) : [...prev, i]));
  };
  const heart = (i) => (
    <IconBtn
      title={selected.includes(i) ? "Убрать из подборки" : "Оставить для сравнения"}
      className={"pick " + (selected.includes(i) ? "liked" : "")}
      icon={Heart}
      aria-pressed={selected.includes(i)}
      onClick={() => like(i)}
    />
  );
  useEffect(() => {
    function hot(e) {
      if (
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target.closest("input,textarea,select,[contenteditable],[role=menu],.cmd-box")
      )
        return;
      if (e.key === "Escape") {
        if (zoom) scale(false);
        else grid(!overview);
      }
      if (!overview && ["ArrowRight", "ArrowLeft"].includes(e.key)) {
        e.preventDefault();
        open(index + (e.key === "ArrowRight" ? 1 : -1));
      }
      if (/^[0-9]$/.test(e.key)) open(Number(e.key) - 1);
    }
    document.addEventListener("keydown", hot);
    return () => document.removeEventListener("keydown", hot);
  });
  useLayoutEffect(() => {
    if (embedded) return;
    const measure = () =>
      shell.current.style.setProperty(
        "--max",
        Math.min(1380, Math.max(740, ((window.innerHeight - 208) * 1100) / 684)) + "px",
      );
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return (
    <div
      ref={shell}
      className={
        "gallery " +
        (desktop ? "edition4 " : lab ? "edition3 " : "edition2 ") +
        (embedded ? "inline" : "standalone") +
        (overview ? " gridmode" : "")
      }
    >
      {overview ? (
        <>
          <div className="bar">
            <IconBtn icon={GalleryHorizontalEnd} title="Смотреть по одному" onClick={() => open(index)} />
            <div className="name">
              <b>ordnNote</b>
              <span> / </span>
              <span>{only ? "Подборка" : lab ? "Лаборатория" : desktop ? "Редактор" : "Варианты"}</span>
            </div>
            <span className="stretch" />
            {!lab && (
              <button className="viewall themes-all" title={nextMode + " темы"} onClick={cycleThemes}>
                {allDark ? <Sun size={16} /> : allLight ? <PanelTop size={16} /> : <Moon size={16} />}
                <span>{nextMode}</span>
              </button>
            )}
            <button
              className="viewall shortlist"
              disabled={!selected.length}
              aria-pressed={only}
              onClick={() => filter(!only)}
            >
              <Heart size={16} fill={only ? "currentColor" : "none"} />
              {only ? "Все 10" : "Выбранные"}
              {!only ? " (" + selected.length + ")" : ""}
            </button>
          </div>
          <div className="overview">
            {directions.map(
              ([name, detail], i) =>
                (!only || selected.includes(i)) && (
                  <section key={i}>
                    <div
                      role="button"
                      tabIndex={0}
                      className="preview"
                      onClick={() => open(i)}
                      onKeyDown={(e) => {
                        if (["Enter", " "].includes(e.key)) {
                          e.preventDefault();
                          open(i);
                        }
                      }}
                      aria-label={"Открыть вариант " + name}
                    >
                      <Thumb Screen={Screen} index={i} dark={themes[i]} />
                      <div className="name">
                        <small>{num(i)}</small>
                        <b>{name}</b>
                      </div>
                      <div className="detail">{detail}</div>
                    </div>
                    {heart(i)}
                  </section>
                ),
            )}
          </div>
        </>
      ) : (
        <>
          <div className="bar">
            <IconBtn icon={ChevronLeft} title="Предыдущий вариант" onClick={() => open(index - 1)} />
            <IconBtn icon={ChevronRight} title="Следующий вариант" onClick={() => open(index + 1)} />
            <div className="name" aria-live="polite">
              <small>{num(index)}</small>
              <b>{directions[index][0]}</b>
            </div>
            <span className="stretch" />
            <IconBtn
              icon={zoom ? Shrink : Expand}
              title={zoom ? "Уменьшить макет" : "Увеличить макет"}
              className="zoom"
              onClick={() => scale(!zoom)}
            />
            {!lab && (
              <IconBtn
                icon={themes[index] ? Sun : Moon}
                className="theme-btn"
                title={themes[index] ? "Светлая тема" : "Тёмная тема"}
                onClick={toggleTheme}
              />
            )}
            {heart(index)}
            <button className="viewall" onClick={() => grid(true)}>
              <LayoutGrid size={15} />
              Все 10
            </button>
          </div>
          <div className={"viewport " + (zoom ? "magnify" : "")}>
            <Screen
              key={index}
              {...{ index, pages, updatePages, prefs, configure, dark: themes[index], toggleTheme }}
            />
          </div>
          <div className="guidance">{directions[index][2]}</div>
          <div className="strip">
            {directions.map(([name], i) => (
              <div
                key={i}
                aria-label={name}
                title={num(i) + " " + name}
                role="button"
                tabIndex={0}
                aria-pressed={i === index}
                onClick={() => open(i)}
                onKeyDown={(e) => {
                  if (["Enter", " "].includes(e.key)) {
                    e.preventDefault();
                    open(i);
                  }
                }}
              >
                <Thumb Screen={Screen} index={i} dark={themes[i]} />
                <span>
                  {num(i)}
                  {selected.includes(i) && <Heart size={10} fill="currentColor" />}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
