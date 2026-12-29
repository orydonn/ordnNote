import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Gallery } from "../Gallery";
import { directions, seed } from "./data";
import { Context, Overlay } from "./ui";
import { Desktop } from "./layouts";

function Screen({
  index,
  mini = false,
  pages = seed,
  updatePages,
  dark,
  toggleTheme,
  prefs = {},
  configure,
}) {
  const ref = useRef(),
    added = useRef(null);
  const initial = prefs.activeId ?? 0;
  const [id, select] = useState(initial),
    [other, pair] = useState(initial === 1 ? 0 : 1);
  const [popup, open] = useState(null),
    [side, show] = useState(index !== 6),
    [inspector, inspect] = useState([1, 5, 8, 9].includes(index));
  const [tabs, changeTabs] = useState(() => [...new Set([initial, 0, 2, 4])].slice(0, 3)),
    [history, remember] = useState([initial]),
    [position, jump] = useState(0);
  const [size, resize] = useState(0),
    [syntax, markdown] = useState(index === 7),
    [wide, widen] = useState(false);
  const note = (key) => pages.find((p) => p.id === key),
    active = note(id);
  useLayoutEffect(() => {
    const box = ref.current;
    function fit() {
      box.firstElementChild.style.transform = "scale(" + box.getBoundingClientRect().width / 1100 + ")";
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  function mutate(p, data) {
    updatePages((list) => list.map((n) => (n.id === p.id ? { ...n, ...data, time: "Сейчас" } : n)));
  }
  function go(n, viaHistory = false) {
    open(null);
    if (n === id) return;
    if (!viaHistory) {
      remember([...history.slice(0, position + 1), n]);
      jump(position + 1);
    }
    if (other === n) pair(id);
    select(n);
    configure({ activeId: n });
    changeTabs((t) => (t.includes(n) ? t : [...t.slice(-2), n]));
  }
  function closeTab(n) {
    const next = tabs.filter((k) => k !== n);
    if (next.length === 0) return;
    changeTabs(next);
    if (n === id) go(next.at(-1));
  }
  function create(title = "") {
    const id = Math.max(...pages.map((p) => p.id)) + 1;
    added.current = id;
    updatePages((prev) => [
      {
        title,
        body: "",
        tags: [],
        links: [],
        time: "Сейчас",
        group: active.group,
        id,
        status: 1,
        star: false,
      },
      ...prev,
    ]);
    go(id);
  }
  useLayoutEffect(() => {
    if (added.current === id) {
      added.current = null;
      ref.current.querySelector(active.title ? ".d-main .mb-text" : ".d-title")?.focus();
    }
  }, [id]);
  useEffect(() => {
    if (mini) return;
    const keys = (e) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape" && popup !== null) {
        e.preventDefault();
        open(null);
        return;
      }
      if (!e.metaKey && !e.ctrlKey) return;
      if (e.code === "KeyK") {
        e.preventDefault();
        open(popup === "search" ? null : "search");
      }
      if (e.code === "KeyN") {
        e.preventDefault();
        create();
      }
    };
    document.addEventListener("keydown", keys, true);
    return () => document.removeEventListener("keydown", keys, true);
  });
  const data = {
    index,
    mini,
    dark,
    toggleTheme,
    active,
    pages,
    note,
    go,
    mutate,
    create,
    show,
    side,
    inspector,
    inspect,
    popup,
    open,
    tabs,
    closeTab,
    other,
    pair,
    syntax,
    markdown,
    size,
    resize,
    wide,
    widen,
    ref,
    canBack: !!position,
    canNext: position + 1 < history.length,
    travel: (dir) => {
      jump(position + dir);
      go(history[position + dir], true);
    },
    find: () => open("search"),
    star: () => mutate(active, { star: !active.star }),
    linked: active.links.map(note),
    backlinks: pages.filter((n) => n.links.includes(id)),
    jumpTo: (i) =>
      ref.current
        .querySelectorAll(".d-main .mb-row[data-kind=heading]")
        [i]?.scrollIntoView({ block: "start", behavior: "smooth" }),
  };
  return (
    <div ref={ref} inert={mini} aria-hidden={mini || undefined} className={"screen " + (mini ? "mini" : "")}>
      <div
        className={
          "window desktop ds" +
          index +
          (dark ? " night" : "") +
          (wide ? " d-wide" : "") +
          (syntax ? " codeview" : "")
        }
        style={{ "--adjust": size + "px" }}
      >
        <Context.Provider value={data}>
          <Desktop />
          {popup !== null && <Overlay key={popup} />}
        </Context.Provider>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")).render(
  <Gallery desktop Screen={Screen} directions={directions} seed={seed} />,
);
