import React, { useLayoutEffect, useRef } from "react";
import { Clock3, Link2, Image } from "lucide-react";
import { Blocks } from "../modern/Blocks";
import { useDesk, Glyph, Photo, Space } from "./ui";
import { Status, Tags, Props } from "./details";
import { folders, label, pictures } from "./data";

function Title({ p, second }) {
  const { mini, mutate } = useDesk();
  const ref = useRef();
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && el !== document.activeElement && el.textContent !== p.title) el.textContent = p.title;
  }, [p.title, p.id]);
  const cls = second ? "d-alt-title" : "d-title";
  if (mini) return <h1 className={cls}>{label(p)}</h1>;
  return (
    <h1
      ref={ref}
      aria-label={second ? "Заголовок второй записи" : "Заголовок"}
      role="textbox"
      spellCheck={false}
      contentEditable="plaintext-only"
      className={cls}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.closest(".d-paper").querySelector(".mb-text")?.focus();
        }
      }}
      onInput={(e) => mutate(p, { title: e.currentTarget.textContent.replace(/\n/g, " ") })}
    />
  );
}
function PageIcon({ p }) {
  if (p.id !== 0)
    return (
      <span className="d-page-icon">
        <Glyph p={p} size={49} />
      </span>
    );
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="d-page-icon">
      <path d="M27 29 18 51M19 11 37 9" fill="none" stroke="#262321" strokeWidth="4" strokeLinecap="round" />
      <path fill="#ed6a38" d="M10 55a6 6 0 0 1 6-6h15a6 6 0 0 1 6 6v2H10Z" />
      <path d="M17 11 27 31 18 50" fill="none" stroke="#bd4923" strokeWidth="5" strokeLinecap="round" />
      <circle cx="27" cy="31" r="4.5" fill="#ed6a38" />
      <circle cx="17" cy="11" r="4.5" fill="#ed6a38" />
      <g transform="rotate(-34 43 19)">
        <circle cx="43" cy="28" r="8" fill="#ffcc5e" />
        <rect x="38" y="2" width="10" height="9" rx="3" fill="#c44120" />
        <path d="M25 25a18 18 0 0 1 36 0v2H25Z" fill="#f4622f" />
        <path d="M29 22q2-9 12-11" fill="none" stroke="#ffa464" strokeWidth="3" strokeLinecap="round" />
      </g>
    </svg>
  );
}
function Related({ p, md = false }) {
  const { note, go } = useDesk();
  if (!p.links.length) return null;
  return (
    <div className={"d-ref" + (md ? " d-ref-md" : "")}>
      {!md && <Link2 size={16} />}
      {p.links.map((id) => (
        <button key={id} onClick={() => go(id)} className="d-clip">
          {md ? "[[" + label(note(id)) + "]]" : label(note(id))}
        </button>
      ))}
    </div>
  );
}
function PictureRow({ p }) {
  const list = p.id === 0 ? [0, 1, 2] : p.photo != null ? [p.photo] : [];
  if (!list.length) return null;
  return (
    <div className={"d-pics pics" + list.length}>
      {list.map((id) => (
        <Photo key={id} id={id} />
      ))}
    </div>
  );
}
function Header({ p, second }) {
  const { index, syntax } = useDesk();
  const time = p.time.includes(":") ? "Сегодня в " + p.time : p.time;
  if (syntax)
    return (
      <>
        <Title p={p} second={second} />
        <div className="d-md-meta">
          <Tags p={p} />
        </div>
      </>
    );
  return (
    <>
      {index === 0 && <PageIcon p={p} />}
      {index === 2 && <div className="d-center-date">{time}</div>}
      {index === 4 && <span className="d-date">{time}</span>}
      {index === 5 && (
        <div className="d-kicker">
          <Glyph p={p} size={21} />
          {folders[p.group]}
        </div>
      )}
      {index === 6 && (
        <div className="d-meta">
          <span>{folders[p.group]}</span>
          <span>{time}</span>
        </div>
      )}
      <Title p={p} second={second} />
      {index === 0 && <Props p={p} />}
      {index === 1 && (
        <>
          <div className="d-meta">
            <Tags p={p} />
          </div>
          <Related md p={p} />
        </>
      )}
      {index === 2 && <PictureRow p={p} />}
      {index === 3 && (
        <>
          <div className="d-meta">
            <Status p={p} />
            <Clock3 size={14} />
            {time}
            <Tags p={p} />
          </div>
          <Related p={p} />
        </>
      )}
      {index === 4 && <div className="d-rule" />}
      {index === 5 && <Related p={p} />}
      {index === 6 && p.photo != null && <Photo id={p.id === 0 ? 1 : p.photo} cls="d-photo-large" />}
      {index === 8 && (
        <div className="d-meta">
          <Status p={p} />
          <Tags p={p} />
          <Space />
          {time}
        </div>
      )}
      {index === 9 &&
        (second && p.photo != null ? (
          <Photo id={p.photo} cls="d-photo-large" />
        ) : (
          <div className="d-meta">
            <Status p={p} />
            <Tags p={p} />
          </div>
        ))}
    </>
  );
}
export function Paper({ second = false }) {
  const { active, other, note, mini, mutate, index, open, syntax } = useDesk();
  const p = second ? note(other) : active;
  return (
    <div className={"d-paper-wrap d-scroll d-grow " + (second ? "d-second" : "d-main")} key={p.id}>
      {index === 0 && !syntax && p.photo != null && (
        <button
          className="d-cover"
          aria-label="Сменить обложку"
          style={{ backgroundImage: "var(--" + pictures[p.photo][0] + ")" }}
          onClick={() => open("cover")}
        >
          <span>
            <Image size={15} />
            Сменить обложку
          </span>
        </button>
      )}
      <article className={"d-paper" + (p.photo != null ? " has-photo" : "")}>
        <Header p={p} second={second} />
        <Blocks mini={mini} value={p.body} onChange={(body) => mutate(p, { body })} />
        {(![1, 3, 5].includes(index) || syntax) && <Related p={p} md={syntax} />}
      </article>
    </div>
  );
}
