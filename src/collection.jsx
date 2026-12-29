import React, { useState, useRef } from "react";
import {
  Search,
  Plus,
  Undo2,
  ArrowUpRight,
  ArrowUp,
  GripHorizontal,
  Headphones,
  Hash,
  Layers,
} from "lucide-react";
import { useNotes, Dots, Art, Btn, Tools, SearchBar, Text } from "./shared";
import { folders, caption, date } from "./data";
const slots = [
  [354, 119, -2],
  [53, 146, -6],
  [760, 344, 6],
  [82, 399, 4],
  [777, 110, -4],
];
function Leaf({ n, i, position, raise, move, z }) {
  const { openEditor } = useNotes();
  const drag = useRef(null);
  const [x, y, a] = position;
  function start(e) {
    const target = e.currentTarget;
    const ratio = 1100 / target.closest(".window").getBoundingClientRect().width;
    target.setPointerCapture(e.pointerId);
    drag.current = { dx: x - e.clientX * ratio, dy: y - e.clientY * ratio, ratio };
    raise();
  }
  function shift(e) {
    if (!drag.current) return;
    const { dx, dy, ratio } = drag.current;
    move([
      Math.min(990, Math.max(-110, dx + e.clientX * ratio)),
      Math.min(615, Math.max(62, dy + e.clientY * ratio)),
      a,
    ]);
  }
  return (
    <section
      className={"leaf leaf" + i}
      style={{ left: x, top: y, transform: "rotate(" + a + "deg)", zIndex: z }}
      onDoubleClick={() => openEditor(n)}
    >
      <div
        className="handle"
        onPointerDown={start}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onPointerMove={shift}
      >
        <GripHorizontal size={21} />
      </div>
      <Btn label={"Открыть «" + n.title + "»"} icon={ArrowUpRight} size={16} onClick={() => openEditor(n)} />
      {i === 0 ? (
        <>
          <Art n={n} />
          <h2>{n.title}</h2>
          <Text n={n} end={5} read />
        </>
      ) : i === 2 ? (
        <>
          <Art n={n} />
          <h3>{n.title}</h3>
        </>
      ) : (
        <>
          <h3>{n.title}</h3>
          {i === 1 && n.id === 1 ? <Text n={n} start={2} end={5} read /> : <p>{caption(n)}</p>}
        </>
      )}
    </section>
  );
}
export function Table() {
  const { all, active, create } = useNotes();
  const [positions, set] = useState(slots),
    [layers, lift] = useState([4, 1, 3, 2, 1]);
  const cards = [active, ...[1, 2, 3, 5].map((id) => all.find((n) => n.id === (id === active.id ? 0 : id)))];
  return (
    <div className="tabletop">
      <header>
        <Dots />
        <span className="deskname">Рабочий стол</span>
        <div className="stretch" />
        <Tools actions="search new">
          <Btn
            label="Вернуть листки на места"
            icon={Undo2}
            onClick={() => {
              set(slots);
              lift([4, 1, 3, 2, 1]);
            }}
          />
        </Tools>
      </header>
      <svg viewBox="0 0 1100 684" className="sketch" aria-hidden="true">
        <path
          d="M253 412q83 -12 96 -98m-17 19 18 -24 9 25M729 322q73 5 113 45m-26 -8 30 12 -5 -21"
          stroke="#76674e"
          fill="none"
          strokeLinecap="round"
          strokeWidth="2.3"
        />
      </svg>
      {cards.map((n, i) => (
        <Leaf
          key={n.id}
          n={n}
          i={i}
          position={positions[i]}
          z={layers[i]}
          raise={() => lift(layers.map((z, j) => (i === j ? Math.max(...layers) + 1 : z)))}
          move={(pos) => set(positions.map((p, j) => (j === i ? pos : p)))}
        />
      ))}
    </div>
  );
}
function Soundwave() {
  return (
    <div className="wave">
      <Headphones />
      {Array.from({ length: 36 }, (_, i) => (
        <i
          key={i}
          style={{ height: Math.round(7 + Math.abs(Math.cos(i * 1.76)) * Math.abs(Math.sin(0.3 * i)) * 36) }}
        />
      ))}
    </div>
  );
}
export function Album() {
  const { all, openEditor, create } = useNotes();
  const [scope, set] = useState(-1);
  const order = [0, 1, 2, 7, 6, 3, 5, 4, 8, 9];
  const items = all
    .filter((n) => scope < 0 || n.folder === scope)
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return (
    <div className="album stack">
      <header>
        <Dots />
        <span className="stretch" />
        <SearchBar />
        <button className="albumadd" onClick={() => create(scope >= 0 ? scope : 0)}>
          <Plus size={18} />
          Новая заметка
        </button>
      </header>
      <div className="albumtop">
        <h1>Мои заметки</h1>
        <nav>
          {["Все", ...folders].map((s, i) => (
            <button key={i} className={scope === i - 1 ? "selected" : ""} onClick={() => set(i - 1)}>
              {s}
            </button>
          ))}
        </nav>
      </div>
      <div className="albums scroll" key={scope}>
        {[0, 1, 2].map((c) => (
          <div key={c}>
            {items
              .filter((n, i) => i % 3 === c)
              .map((n) => (
                <button key={n.id} className={"tile tile" + n.id} onClick={() => openEditor(n)}>
                  <Art n={n} />
                  {n.id === 6 && <Soundwave />}
                  <div className="tiletext">
                    <h3>{n.title}</h3>
                    {n.id === 1 && n.body.includes("- [") ? (
                      <div className="cafes">
                        {n.body
                          .split("\n")
                          .slice(2, 5)
                          .map((t, j) => (
                            <div key={j}>
                              <i />
                              {t.slice(6).split(",")[0]}
                            </div>
                          ))}
                      </div>
                    ) : (
                      <p>{caption(n)}</p>
                    )}
                    <div className="tilemeta">
                      {date(n)}
                      <span>#{n.tag}</span>
                    </div>
                  </div>
                </button>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}
export function Feed() {
  const { all, find, quick, openEditor } = useNotes();
  const [tag, choose] = useState(""),
    [text, write] = useState("");
  const ref = useRef(null);
  const items = all.filter((n) => !tag || n.tag === tag);
  const tags = [...new Set(all.map((n) => n.tag))];
  const send = () => {
    if (!text.trim()) return;
    quick(text.trim(), tag);
    write("");
    ref.current.scrollTop = 0;
  };
  return (
    <div className="feed split">
      <aside>
        <header>
          <Dots />
        </header>
        <div className="feedlogo">
          ordn<span>Note</span>
        </div>
        <button className="findfeed" onClick={() => find()}>
          <Search size={18} />
          Поиск <kbd>⌘ K</kbd>
        </button>
        <button className={!tag ? "on" : ""} onClick={() => choose("")}>
          <Layers size={18} />
          Вся лента
        </button>
        <h3>Метки</h3>
        <nav className="scroll">
          {tags.map((t) => (
            <button key={t} className={t === tag ? "on" : ""} onClick={() => choose(t)}>
              <Hash size={17} />
              {t}
              <small>{all.filter((n) => n.tag === t).length}</small>
            </button>
          ))}
        </nav>
      </aside>
      <main>
        <div className="flow scroll" ref={ref} key={tag}>
          {items.map((n, i) => (
            <React.Fragment key={n.id}>
              {n.day !== items[i - 1]?.day && (
                <div className="delineate">
                  {date(n)}
                  <i />
                </div>
              )}
              <button className="post" onClick={() => openEditor(n)}>
                <time>{n.time}</time>
                <div className="entry">
                  <h2>{n.title}</h2>
                  <p>{caption(n)}</p>
                  <Art n={n} />
                  <span>#{n.tag}</span>
                </div>
                <ArrowUpRight size={18} />
              </button>
            </React.Fragment>
          ))}
        </div>
        <div className="writebox">
          <textarea
            aria-label="Быстрая запись"
            rows={2}
            value={text}
            placeholder="Записать мысль…"
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send();
            }}
          />
          <kbd>⌘ ↵</kbd>
          <Btn icon={ArrowUp} size={21} disabled={!text.trim()} label="Добавить в ленту" onClick={send} />
        </div>
      </main>
    </div>
  );
}
