import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Gallery } from "../Gallery";
import { Desk, Finder } from "./common";
import { seed, directions } from "./data";
import { Room } from "./Room";
import { Vinyl } from "./Vinyl";
import { Keys } from "./Keys";
import { Transit } from "./Transit";
import { Fern } from "./Fern";
import { Books } from "./Books";
import { Orbit } from "./Orbit";
import { Mosaic } from "./Mosaic";
import { Fan } from "./Fan";
import { Cabin } from "./Cabin";
const views = [Room, Vinyl, Keys, Transit, Fern, Books, Orbit, Mosaic, Fan, Cabin];
function Screen({ index, mini = false, pages: notes = seed, updatePages, prefs = {}, configure }) {
  const ref = useRef(),
    justAdded = useRef(null);
  const View = views[index];
  const [id, setId] = useState(directions[index][3]);
  const [search, show] = useState(false);
  const active = notes.find((n) => n.id === id);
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
  function save(note, fields) {
    updatePages((list) => list.map((n) => (n.id === note.id ? { ...n, ...fields } : n)));
  }
  function go(id) {
    setId(id);
    show(false);
  }
  function step(dir) {
    go(notes[(notes.indexOf(active) + dir + notes.length) % notes.length].id);
  }
  function create(title = "") {
    const id = notes.length;
    justAdded.current = id;
    updatePages((prev) => [...prev, { id, title: typeof title === "string" ? title.trim() : "", body: "" }]);
    go(id);
  }
  useLayoutEffect(() => {
    if (justAdded.current !== id || mini) return;
    justAdded.current = null;
    const field = ref.current.querySelector(active.title ? ".mb-text" : ".lx-title");
    field?.focus();
  }, [id, mini]);
  useEffect(() => {
    if (mini) return;
    function hot(e) {
      if (e.key === "Escape" && search) {
        e.preventDefault();
        show(false);
        return;
      }
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.code === "KeyK") {
        e.preventDefault();
        show((v) => !v);
      }
      if (e.code === "KeyN") {
        e.preventDefault();
        create();
      }
    }
    document.addEventListener("keydown", hot, true);
    return () => document.removeEventListener("keydown", hot, true);
  });
  const value = {
    mini,
    active,
    notes,
    save,
    go,
    step,
    create,
    prefs,
    configure,
    find: () => show(true),
    close: () => show(false),
  };
  return (
    <div className={"screen " + (mini ? "mini" : "")} ref={ref} inert={mini} aria-hidden={mini || undefined}>
      <div className="window lab">
        <Desk.Provider value={value}>
          <View {...value} />
          {search && <Finder />}
        </Desk.Provider>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")).render(
  <Gallery lab Screen={Screen} seed={seed} directions={directions} />,
);
