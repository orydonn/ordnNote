import React from "react";
import {
  Clock3,
  Tag,
  Network,
  List,
  CircleDashed,
  ArrowUpRight,
  ArrowDownLeft,
  Info,
  SquareCheck,
} from "lucide-react";
import { label, states } from "./data";
import { useDesk, Line, Photo, Space, InspectorButton } from "./ui";

export function Status({ p }) {
  const { mutate } = useDesk();
  return (
    <button
      title="Изменить статус"
      className={"d-status d-state" + p.status}
      onClick={() => mutate(p, { status: (p.status + 1) % 3 })}
    >
      <i />
      {states[p.status]}
    </button>
  );
}
export function Tags({ p }) {
  return (
    <span className="d-tags">
      {p.tags.map((t) => (
        <span key={t}>#{t}</span>
      ))}
    </span>
  );
}
export function Props({ p }) {
  return (
    <div className="d-props">
      <div>
        <span>
          <CircleDashed size={16} />
          Статус
        </span>
        <Status p={p} />
      </div>
      <div>
        <span>
          <Tag size={15} />
          Метки
        </span>
        <Tags p={p} />
      </div>
      <div>
        <span>
          <Clock3 size={15} />
          Изменено
        </span>
        {p.time.includes(":") ? "Сегодня в " : ""}
        {p.time}
      </div>
    </div>
  );
}
export function Outline() {
  const { active, jumpTo } = useDesk();
  const lines = active.body.split("\n").filter((l) => l.startsWith("## "));
  return (
    <div className="d-outline">
      {lines.map((l, i) => (
        <button key={i} className="d-clip" onClick={() => jumpTo(i)}>
          {l.slice(3)}
        </button>
      ))}
      {!lines.length && <small>Пока нет заголовков</small>}
    </div>
  );
}
function Graph() {
  const { go, active, linked, backlinks, pages } = useDesk();
  const neighbors = [...new Set([...linked, ...backlinks])];
  const all = [active, ...neighbors, ...pages.filter((p) => p !== active && !neighbors.includes(p))].slice(
    0,
    13,
  );
  const coords = [
    [113, 81],
    [41, 75],
    [127, 25],
    [178, 101],
    [86, 147],
    [169, 47],
    [51, 26],
    [80, 51],
    [26, 130],
    [201, 143],
    [99, 11],
    [143, 143],
    [198, 69],
  ];
  const related = all
    .map((p, i) =>
      all
        .map((q, j) => (j > i && (p.links.includes(q.id) || q.links.includes(p.id)) ? [i, j] : null))
        .filter(Boolean),
    )
    .flat();
  return (
    <div className="d-graph">
      <svg viewBox="0 0 220 166" aria-label="Граф связей">
        {related.map(([i, j]) => (
          <line
            key={i + ":" + j}
            x1={coords[i][0]}
            y1={coords[i][1]}
            x2={coords[j][0]}
            y2={coords[j][1]}
            stroke="currentColor"
            opacity={i === 0 ? 0.65 : 0.32}
          />
        ))}
        {all.map((p, i) => {
          const [x, y] = coords[i];
          return (
            <g
              className={"d-node" + (i === 0 ? " current" : neighbors.includes(p) ? " near" : "")}
              key={p.id}
              role="button"
              aria-label={label(p)}
              tabIndex={0}
              transform={"translate(" + x + " " + y + ")"}
              onClick={() => go(p.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  go(p.id);
                }
              }}
            >
              <title>{label(p)}</title>
              <circle r="12" fill="transparent" />
              {!i && <circle r="15" fill="var(--accent)" opacity=".21" />}
              <circle r={i === 0 ? 8 : neighbors.includes(p) ? 4.9 : 3.1} fill="currentColor" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
export function Progress({ p }) {
  const tasks = p.body.split("\n").filter((l) => /^- \[[ Xx]\]/.test(l));
  const done = tasks.filter((l) => l[3] !== " ").length;
  if (!tasks.length) return null;
  return (
    <div className="d-progress">
      <div>
        <SquareCheck size={16} />
        Задачи
        <Space />
        {done} из {tasks.length}
      </div>
      <div>
        <i style={{ width: (100 * done) / tasks.length + "%" }} />
      </div>
    </div>
  );
}
function LinkList({ back = false }) {
  const { linked, backlinks } = useDesk();
  const list = back ? backlinks : linked,
    Icon = back ? ArrowDownLeft : ArrowUpRight;
  return (
    <div className="d-incoming">
      <b>
        <Icon size={16} />
        {back ? "Обратные ссылки" : "Ссылки из заметки"}
        <Space />
        <small>{list.length}</small>
      </b>
      {list.map((p) => (
        <Line key={p.id} p={p} plain />
      ))}
      {!list.length && <small>Нет ссылок</small>}
    </div>
  );
}
export function Details() {
  const { active, index, inspector } = useDesk();
  if (!inspector || index === 9) return null;
  return (
    <aside className="d-details d-scroll">
      {index === 1 ? (
        <>
          <b>
            <Network size={16} />
            Локальный граф
            <Space />
            <InspectorButton />
          </b>
          <Graph />
          <LinkList back />
          <LinkList />
        </>
      ) : index === 5 ? (
        <>
          <b>
            <Info size={17} />
            Свойства
            <Space />
            <InspectorButton />
          </b>
          <Props p={active} />
          <Progress p={active} />
          {active.photo != null && (
            <div className="d-attachments">
              <b>Вложения</b>
              <div>
                <Photo id={active.photo} />
                {active.id === 0 && <Photo id={2} />}
              </div>
            </div>
          )}
          <LinkList back />
        </>
      ) : (
        <>
          <b>
            <List size={17} />
            На странице
            <Space />
            <InspectorButton />
          </b>
          <Outline />
          <LinkList />
        </>
      )}
    </aside>
  );
}
