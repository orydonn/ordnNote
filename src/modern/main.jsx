import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Gallery } from "../Gallery";
import { seed, directions } from "./data";
import { Workspace, CommandPalette } from "./ui";
import { views } from "./layouts";

function Screen({ index, mini = false, pages = seed, updatePages, dark, toggleTheme }) {
  const ref = useRef();
  const focusCreated = useRef(null);
  const Layout = views[index];
  const first = directions[index][3];
  const [activeId, setId] = useState(first),
    [partner, setPartner] = useState(3);
  const [side, setSide] = useState(true),
    [popup, setPopup] = useState(index === 5 ? "search" : null);
  const [showPage, setShowPage] = useState(index !== 8);
  const [recent, setRecent] = useState(() => [
    first,
    ...pages.filter((p) => p.id !== first).map((p) => p.id),
  ]);
  const [tabs, openTabs] = useState(() => [...new Set([first, 0, 1, 4])].slice(0, 3));
  const [past, prev] = useState([]),
    [future, next] = useState([]);
  const active = pages.find((p) => p.id === activeId);
  useLayoutEffect(() => {
    const box = ref.current;
    const fit = () =>
      (box.firstElementChild.style.transform = "scale(" + box.getBoundingClientRect().width / 1100 + ")");
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  function mutate(p, data) {
    updatePages((items) => items.map((n) => (n.id === p.id ? { ...n, ...data, updated: "Сейчас" } : n)));
  }
  function go(id, history = true) {
    setPopup(null);
    setShowPage(true);
    if (activeId === id) return;
    if (history) {
      prev((v) => [...v, activeId]);
      next([]);
    }
    if (id === partner) setPartner(activeId);
    setId(id);
    setRecent((old) => [id, ...old.filter((n) => n !== id)]);
    openTabs((old) => (old.includes(id) ? old : [...old.slice(-2), id]));
  }
  function create(source) {
    const id = Math.max(...pages.map((p) => p.id)) + 1;
    const p = source
      ? { ...source, title: label(source) + " (копия)" }
      : { title: "", body: "", group: active.group, icon: "file", color: "gray", status: 0 };
    updatePages((items) => [{ ...p, id, updated: "Сейчас", star: false, day: undefined }, ...items]);
    focusCreated.current = id;
    go(id);
  }
  useLayoutEffect(() => {
    if (focusCreated.current !== activeId) return;
    focusCreated.current = null;
    const el = ref.current?.querySelector(".doc-title");
    if (el) {
      el.focus();
      window.getSelection().selectAllChildren(el);
    }
  }, [activeId]);
  function closeTab(id) {
    const rest = tabs.filter((t) => t !== id);
    openTabs(rest);
    go(rest.at(-1));
  }
  function back() {
    if (past.length) {
      next((v) => [...v, activeId]);
      prev(past.slice(0, -1));
      go(past.at(-1), false);
    }
  }
  function forward() {
    if (future.length) {
      prev((v) => [...v, activeId]);
      next(future.slice(0, -1));
      go(future.at(-1), false);
    }
  }
  const find = (kind = "search") => setPopup(kind);
  useEffect(() => {
    if (mini) return;
    function shortcuts(e) {
      if (e.defaultPrevented) return;
      if (e.key === "Escape" && popup) {
        e.preventDefault();
        setPopup(null);
        return;
      }
      if (!e.metaKey && !e.ctrlKey) return;
      if (e.code === "KeyK") {
        e.preventDefault();
        setPopup(popup ? null : "search");
      }
      if (e.code === "KeyN") {
        e.preventDefault();
        create();
      }
    }
    document.addEventListener("keydown", shortcuts, true);
    return () => document.removeEventListener("keydown", shortcuts, true);
  });
  const value = {
    mini,
    index,
    pages,
    active,
    mutate,
    go,
    create,
    partner,
    swap: () => go(partner),
    choosePartner: (id) => (id === activeId ? go(partner) : setPartner(id)),
    side,
    setSide,
    showPage,
    setShowPage,
    tabs,
    closeTab,
    back,
    forward,
    canBack: past.length > 0,
    canForward: future.length > 0,
    popup,
    find,
    setPopup,
    recent,
    dark,
    toggleTheme,
  };
  return (
    <div className={"screen " + (mini ? "mini" : "")} ref={ref} inert={mini} aria-hidden={mini || undefined}>
      <div className={"window v2 m" + index + (dark ? " night" : "")}>
        <Workspace.Provider value={value}>
          <Layout key={index === 9 ? activeId : index} />
          {popup && <CommandPalette key={popup} />}
        </Workspace.Provider>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")).render(
  <Gallery Screen={Screen} seed={seed} directions={directions} />,
);
