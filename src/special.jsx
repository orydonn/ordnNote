import React, { useState, useRef } from "react";
import {
  CodeXml,
  Braces,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Link2,
  Network,
  ArrowUpRight,
  Folder,
  Eye,
} from "lucide-react";
import { useNotes, NoteIcon, Dots, Art, Btn, Tools, Title, Text } from "./shared";
import { folders, date, pad, plural, count } from "./data";
export function Markdown() {
  const { active: n, update, find } = useNotes();
  const pre = useRef(null);
  const source = "# " + n.title + "\n" + (n.art ? "![" + n.tag + "](" + n.art + ".webp)\n" : "") + n.body;
  const [unparsed, remember] = useState(null);
  const value =
    unparsed && unparsed.title === n.title && unparsed.body === n.body && unparsed.art === n.art
      ? unparsed.raw
      : source;
  function change(e) {
    const value = e.target.value,
      [title, ...lines] = value.split("\n");
    const art = lines[0]?.match(/^!\[.*\]\((lake|kyoto|palette)\.webp\)$/)?.[1];
    if (art) lines.shift();
    const patch = { title: title.replace(/^# /, ""), body: lines.join("\n"), art };
    remember({ ...patch, raw: value });
    update(n, patch);
  }
  return (
    <div className="md stack">
      <header>
        <Dots />
        <span className="stretch" />
        <button onClick={() => find()}>
          <Folder size={16} />
          {folders[n.folder]}
          <ChevronRight size={14} />
          <b>{n.title}.md</b>
        </button>
        <span className="stretch" />
        <Tools />
      </header>
      <div className="split twins">
        <main>
          <div className="mdhead">
            <CodeXml size={17} />
            Markdown
          </div>
          <div className="codebox">
            <div className="syntax" aria-hidden="true" ref={pre}>
              {value.split("\n").map((l, i) => (
                <div
                  className={
                    l.startsWith("#")
                      ? "heading"
                      : l.startsWith("!")
                        ? "imgsrc"
                        : l.startsWith("- ")
                          ? "checked"
                          : ""
                  }
                  key={i}
                >
                  <em>{i + 1}</em>
                  {l.startsWith("- ") ? (
                    <>
                      <strong>{l.slice(0, 5)}</strong>
                      {l.slice(5)}
                    </>
                  ) : (
                    l
                  )}
                  {!l && "\u200b"}
                </div>
              ))}
            </div>
            <textarea
              spellCheck={false}
              aria-label="Markdown"
              value={value}
              onChange={change}
              onScroll={(e) => {
                pre.current.scrollTop = e.target.scrollTop;
              }}
            />
          </div>
        </main>
        <main>
          <div className="mdhead">
            <Eye size={17} />
            Просмотр
          </div>
          <article className="scroll">
            <h1>{n.title}</h1>
            <Art n={n} />
            <Text n={n} read />
          </article>
        </main>
      </div>
      <footer>
        <span>
          <Braces size={16} /> Markdown
        </span>
        <span className="stretch" />
        {plural(count(n.body), ["слово", "слова", "слов"])}
        <span>UTF-8</span>
      </footer>
    </div>
  );
}
const links = [
  [1, 2, 8, 5, 4],
  [0, 2, 3, 6, 9],
  [8, 0, 5, 7, 9],
  [7, 4, 0, 6, 5],
  [0, 3, 2, 9, 7],
  [7, 0, 2, 6, 3],
  [3, 5, 1, 7, 9],
  [3, 5, 2, 6, 0],
  [0, 2, 1, 4, 9],
  [4, 2, 6, 5, 0],
];
export function Graph() {
  const { active: n, all, select, find } = useNotes();
  const neighbors = (links[n.id] || [0, 2, 3, 5, 1]).map((id) => all.find((k) => k.id === id));
  const xy = [
    [229, 216],
    [112, 95],
    [323, 61],
    [365, 293],
    [179, 390],
    [55, 263],
  ];
  return (
    <div className="graph split">
      <main>
        <header>
          <Dots />
          <button onClick={() => find()} className="path">
            <Folder size={17} />
            {folders[n.folder]}
            <ChevronRight size={16} />
            {n.tag}
          </button>
          <span className="stretch" />
          <Tools actions="search star edit new" />
        </header>
        <article key={n.id} className="scroll">
          <Title n={n} />
          <p className="backref">
            <Link2 size={17} />
            {plural(neighbors.length, ["связь", "связи", "связей"])}
          </p>
          <Text n={n} end={1} />
          <Art n={n} />
          <Text n={n} start={1} />
        </article>
      </main>
      <aside>
        <div className="graphhead">
          <Network size={20} />
          Связанные заметки
        </div>
        <div className="nodes">
          <svg viewBox="0 0 460 433" aria-hidden="true">
            {[
              [1, 2],
              [4, 5],
              [2, 3],
              [1, 5],
              [0, 1],
              [0, 2],
              [0, 3],
              [0, 4],
              [0, 5],
            ].map(([a, b]) => (
              <line
                key={a + "-" + b}
                x1={xy[a][0]}
                y1={xy[a][1]}
                x2={xy[b][0]}
                y2={xy[b][1]}
                stroke={a === 0 ? "#84baa4" : "#426357"}
                strokeDasharray={a === 0 ? "" : "4 5"}
              />
            ))}
            <circle cx="229" cy="216" r="95" stroke="#88ac9540" fill="none" strokeDasharray="2 7" />
          </svg>
          {[n, ...neighbors].map((k, i) => (
            <button
              key={k.id}
              className={"node n" + i}
              style={{ left: xy[i][0], top: xy[i][1] }}
              onClick={() => select(k)}
            >
              <div>
                <NoteIcon size={i === 0 ? 26 : 18} n={k} />
              </div>
              <b>{k.title}</b>
            </button>
          ))}
        </div>
        <div className="linklist">
          {neighbors.slice(0, 3).map((k) => (
            <button key={k.id} onClick={() => select(k)}>
              <NoteIcon size={17} n={k} />
              {k.title}
              <ArrowUpRight size={16} />
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}
export function Scenery() {
  const { all, active: n, select, find } = useNotes();
  const i = all.indexOf(n),
    step = (d) => select(all[(i + d + all.length) % all.length]);
  return (
    <div className={"scenery stack " + (n.art === "lake" || (!n.art && i % 2) ? "lake" : "kyoto")}>
      <header>
        <Dots />
        <span className="stretch" />
        <Tools actions="search star edit new" />
      </header>
      <div className="story">
        <div className="scenerytop">
          <button onClick={() => find()}>
            <BookOpen size={17} />
            {folders[n.folder]}
            <ChevronRight size={15} />
            {date(n)}
          </button>
          <div>
            <Btn icon={ChevronLeft} label="Предыдущая заметка" onClick={() => step(-1)} />
            <small>
              {pad(i + 1)} / {all.length}
            </small>
            <Btn label="Следующая заметка" icon={ChevronRight} onClick={() => step(1)} />
          </div>
        </div>
        <div className="scroll" key={n.id}>
          <Title n={n} />
          <Text n={n} />
        </div>
      </div>
    </div>
  );
}
