import React, { memo, useId } from "react";
import { ArrowUpRight, FileText, Unlink, Pencil, Trash2, ArrowRightLeft, MoveUpRight } from "lucide-react";
import { title } from "../model.js";
import { clamp, colors, connector, excerpt, screen } from "./board.js";
import { Tool } from "./Panels.jsx";

function Studio() {
  const light = useId();
  return (
    <svg aria-hidden="true" className="cv-studio" viewBox="0 0 304 104" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={light} x2="0.3" y2="1">
          <stop stopColor="#ffcf8e" stopOpacity=".33" />
          <stop offset="1" stopColor="#ffd697" stopOpacity=".04" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="#688db3" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
        <path
          stroke="#395672"
          d="M18 77h269M47 6v71m-19-9h72V6H28zm0-49h72M28 34h72M28 49h72M79 6v61M24 71h80"
        />
        <path stroke="#527694" d="m29 64 12-10 10 5 15-12 9 6 13-7 11 7" />
        <circle cx="60" cy="27" r="5" fill="#7196b6" stroke="none" />
        <path fill="#24394d" d="M65 82h188v5H65zm6 5h4v18h-4zm172 0h4v18h-4z" />
        <path d="M126 81h42m-27 0V70h11v11" />
        <rect x="107" y="23" width="79" height="48" rx="4" fill="#16293c" stroke="#83a6ca" />
        <rect x="111" y="27" width="71" height="36" rx="1" fill="#294968" stroke="none" />
        <path d="M118 36h23m-23 5h15m-15 10h34m-34 5h22" stroke="#7199c1" />
        <path d="M150 36h14m-25 5h12m-33 5h26" stroke="#abc8da" />
        <path fill="#294662" d="M82 54h17v27H82z" />
        <circle cx="90.5" cy="71" r="5.5" fill="#16293c" />
        <circle cx="90.5" cy="60" r="1.7" />
        <path d="M48 80h21l-3 15H51z" fill="#314e6b" />
        <path
          d="M59 80q-1-16-13-25Q42 67 59 73m0 7Q56 56 67 45q5 14-8 22m0 11q6-15 17-17-2 12-17 17m0 0q-10-10-21-9 4 9 21 9"
          fill="#2f5860"
          stroke="#73aba9"
        />
        <path stroke="#8eb2d0" d="M221 81h21m-10 0 19-33-24-29-12 9m15 50 16-29-21-26" />
        <circle cx="249" cy="48" r="3" fill="#263e56" />
        <circle cx="226" cy="21" r="2" fill="#263e56" />
        <path fill={`url(#${light})`} stroke="none" d="m197 33-36 48h62l-8-38z" />
        <path fill="#c68e60" stroke="#f1bc86" d="m196 33 8-4q6-8 12-3t3 12l-1 8Z" />
        <path d="M201 36q-1 8 9 6" stroke="#ffdda0" fill="#ffdda0" />
        <path d="M190 67h15v14h-15zM205 69q10-2 6 5-2 3-6 2" fill="#835b46" stroke="#e4af83" />
        <path d="M194 62q4-3 1-7m5 7q4-4 1-7" stroke="#ba9980" />
        <path d="M26 95h253" stroke="#395672" />
        <path d="M111 104q0-20 8-20h35q8 0 8 20" fill="#20354b" />
      </g>
    </svg>
  );
}

const NoteContent = memo(function NoteContent({ note, studio }) {
  if (!note)
    return (
      <div className="cv-missing">
        <Unlink size={18} />
        Заметка недоступна
      </div>
    );
  const { text, tags } = excerpt(note);
  return (
    <>
      {studio && <Studio />}
      <div className="cv-note-body">
        <div className="cv-heading">
          <FileText size={17} />
          <strong title={title(note)}>{title(note)}</strong>
          <Tool className="cv-open" name="Открыть заметку" icon={ArrowUpRight} data-open="" />
        </div>
        {text && <div className="cv-excerpt">{text}</div>}
        <div className="cv-tags">{tags || note.group}</div>
      </div>
    </>
  );
});

export const Card = memo(function Card({ card, note, selected, editing, target, onEdit, onBlur }) {
  const lines = card.noteId
    ? Math.floor((card.h - (card.studio ? 196 : 92)) / 21)
    : Math.floor((card.h - 38) / 23);
  return (
    <article
      className={"cv-card " + (card.noteId ? "cv-note" : "cv-sticky")}
      aria-label={
        card.noteId ? (note ? title(note) : "Заметка недоступна") : card.text || "Текстовая карточка"
      }
      tabIndex={0}
      data-card={card.id}
      data-note-id={card.noteId}
      data-color={card.color}
      data-selected={selected}
      data-target={target}
      style={{
        transform: `translate(${card.x}px,${card.y}px)`,
        width: card.w,
        height: card.h,
        "--cv-lines": Math.max(lines, 1),
      }}
    >
      {card.noteId ? (
        <NoteContent note={note} studio={card.studio} />
      ) : editing ? (
        <textarea
          aria-label="Текст карточки"
          autoFocus
          value={card.text}
          placeholder="Введите текст…"
          onChange={(e) => onEdit(e.target.value)}
          onBlur={onBlur}
        />
      ) : (
        <div className="cv-copy">{card.text || <span>Введите текст…</span>}</div>
      )}
      {!editing && (
        <>
          <button
            className="cv-port"
            aria-label="Провести стрелку"
            title="Потяните к другой карточке"
            tabIndex={-1}
          />
          {selected && <span className="cv-resize" title="Изменить размер" />}
        </>
      )}
    </article>
  );
});

export const Lines = memo(function Lines({ edges, cards, selected, preview }) {
  const id = useId();
  return (
    <svg className="cv-lines" width="1" height="1" overflow="visible">
      <defs>
        <marker
          id={id}
          viewBox="0 0 12 12"
          refX="10"
          refY="6"
          markerWidth="12"
          markerHeight="12"
          markerUnits="userSpaceOnUse"
          orient="auto-start-reverse"
        >
          <path
            d="M4 1 10 6 4 11"
            fill="none"
            stroke="context-stroke"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </marker>
      </defs>
      {edges.map((edge) => {
        const { d, start } = connector(cards.get(edge.from), cards.get(edge.to));
        return (
          <g
            key={edge.id}
            data-edge={edge.id}
            className="cv-edge"
            data-selected={selected === edge.id}
            role="button"
            aria-label="Выбрать стрелку"
            tabIndex="0"
          >
            <path d={d} className="cv-hit" />
            <circle cx={start.x} cy={start.y} r="3" />
            <path d={d} className="cv-line" markerEnd={`url(#${id})`} />
          </g>
        );
      })}
      {preview && <path className="cv-line cv-preview" d={preview} markerEnd={`url(#${id})`} />}
    </svg>
  );
});

export function Inspector({ card, edge, cards, view, size, edit, remove, reverse, paint, link, editing }) {
  if (!card && !edge) return null;
  const anchor = card
    ? { x: card.x + card.w / 2, y: card.y }
    : connector(cards.get(edge.from), cards.get(edge.to)).mid;
  const point = screen(anchor, view, size);
  const halfWidth = edge ? 47 : card.noteId ? 64 : 117;
  if (
    card &&
    (point.y + card.h * view.z < 0 ||
      point.y > size.h ||
      point.x + (card.w * view.z) / 2 < 0 ||
      point.x - (card.w * view.z) / 2 > size.w)
  )
    return null;
  return (
    <div
      className="cv-float cv-inspector"
      role="group"
      aria-label={card ? "Карточка" : "Стрелка"}
      onMouseDown={(e) => e.preventDefault()}
      style={{
        left: clamp(point.x, halfWidth, size.w - halfWidth),
        top: clamp(point.y - 48, 7, size.h - 48),
      }}
    >
      {edge ? (
        <Tool name="Развернуть стрелку" icon={ArrowRightLeft} onClick={reverse} />
      ) : (
        <>
          {!card.noteId && (
            <>
              {Object.entries(colors).map(([color, name]) => (
                <button
                  key={color}
                  className="cv-color"
                  title={name}
                  aria-label={name}
                  data-color={color}
                  aria-pressed={card.color === color}
                  onClick={() => paint(color)}
                />
              ))}
              <i />
              {!editing && <Tool name="Изменить текст" icon={Pencil} onClick={edit} size={16} />}
            </>
          )}
          <Tool name="Соединить с карточкой" icon={MoveUpRight} onClick={link} />
        </>
      )}
      <Tool
        className="cv-trash"
        name={edge ? "Удалить стрелку" : "Убрать с холста"}
        icon={Trash2}
        onClick={remove}
        size={16}
      />
    </div>
  );
}
