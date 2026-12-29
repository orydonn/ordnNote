import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  CircleHelp,
  FilePlus2,
  FileText,
  Layers,
  Minus,
  MoveUpRight,
  Plus,
  Redo2,
  Scan,
  StickyNote,
  Undo2,
  X,
} from "lucide-react";
import {
  changeCard,
  connect,
  connector,
  fit,
  makeCard,
  maxZoom,
  minZoom,
  newBoard,
  place,
  removeItem,
  resizeCard,
  reveal,
  screen,
  world,
  zoomAt,
} from "./board.js";
import { useBoards } from "./useBoards.js";
import { Card, Inspector, Lines } from "./Cards.jsx";
import { Panel, Tool } from "./Panels.jsx";

const dragType = "application/x-ordnnote-id";
const cardId = (element) => element?.closest("[data-card]")?.dataset.card;
const edgeId = (element) => element?.closest("[data-edge]")?.dataset.edge;

// Account for the scaled workbench in the HTML preview as well as native Electron windows.
function local(e, stage) {
  const box = stage.getBoundingClientRect();
  return {
    x: ((e.clientX - box.left) * stage.clientWidth) / box.width,
    y: ((e.clientY - box.top) * stage.clientHeight) / box.height,
  };
}

function Empty({ hasNotes, text, search }) {
  return (
    <div className="cv-empty">
      <div className="cv-start">
        {hasNotes && (
          <button onClick={search}>
            <FileText size={17} />
            Добавить заметку
          </button>
        )}
        <button onClick={text}>
          <StickyNote size={17} />
          Добавить текст
        </button>
      </div>
      <span>
        {hasNotes ? "Или перетащите заметку из боковой панели" : "Двойной щелчок по холсту создаёт карточку"}
      </span>
    </div>
  );
}

export function Canvas({ notes, activeId, openNote, value, onChange }) {
  const { doc, board, current, update, write, undo, flush, canUndo, canRedo } = useBoards(
    value,
    notes,
    onChange,
  );
  const stage = useRef();
  const [size, setSize] = useState({ w: 900, h: 680 });
  const [panel, show] = useState(null);
  const [selected, select] = useState(null);
  const [editing, setEditing] = useState(null);
  const [linking, setLinking] = useState(false);
  const [wire, setWire] = useState(null);
  const [space, setSpace] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [draft, setDraft] = useState(null);
  const gesture = useRef(null);
  const typing = useRef(false);

  const lookup = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const cards = useMemo(
    () => new Map(board.cards.map((c) => [c.id, draft?.card?.id === c.id ? draft.card : c])),
    [board.cards, draft?.card],
  );
  const card = cards.get(selected);
  const edge = board.edges.find((e) => e.id === selected);
  const view = draft?.view || board.view || fit(board.cards, size);
  const start = screen({ x: 0, y: 0 }, view, size);
  let grid = 24 * view.z;
  while (grid < 15) grid *= 2;
  while (grid > 35) grid /= 2;

  const focus = () => stage.current?.focus({ preventScroll: true });
  function stopGesture() {
    gesture.current = null;
    setDraft(null);
    setWire(null);
  }
  useLayoutEffect(() => {
    const node = stage.current;
    const measure = () => setSize({ w: node.clientWidth, h: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    focus();
    const clear = () => {
      stopGesture();
      setSpace(false);
      setDropping(false);
    };
    const up = (e) => {
      if (e.code === "Space") setSpace(false);
    };
    window.addEventListener("blur", clear);
    window.addEventListener("keyup", up);
    return () => {
      observer.disconnect();
      window.removeEventListener("blur", clear);
      window.removeEventListener("keyup", up);
    };
  }, []);

  function close() {
    show(null);
    focus();
  }
  function reset(next = null) {
    stopGesture();
    setLinking(false);
    setEditing(null);
    select(next);
    close();
  }
  function display(kind) {
    reset();
    show(kind);
  }
  function switchBoard(id) {
    reset();
    if (doc.active !== id) write({ ...doc, active: id }, "navigate");
  }
  function saveName(name) {
    if (panel === "create") {
      const next = newBoard(name);
      write({ active: next.id, boards: [...doc.boards, next] });
    } else if (board.name !== name) update({ ...board, name });
    reset();
  }
  function removeBoard() {
    const boards = doc.boards.filter((b) => b.id !== board.id);
    if (boards.length) write({ active: boards[0].id, boards });
    reset();
  }
  function travel(redo) {
    reset();
    undo(redo);
  }
  function editBoard(next) {
    if (board !== next) update({ ...next, view });
  }
  function add(noteId, point) {
    if (noteId && !lookup.has(noteId)) return;
    const next = place(makeCard(noteId), point ? [] : board.cards, point || view);
    update({ ...board, cards: [...board.cards, next], view: reveal(next, view, size) });
    reset(next.id);
    if (!noteId) {
      typing.current = true; // Creating and immediately typing constitute one undo step.
      setEditing(next.id);
    }
  }
  function remove() {
    if (selected) editBoard(removeItem(board, selected));
    reset();
  }
  function activate(item) {
    if (!item) return;
    if (item.noteId) {
      if (lookup.has(item.noteId)) {
        flush();
        openNote(item.noteId);
      }
    } else {
      reset(item.id);
      typing.current = false;
      setEditing(item.id);
    }
  }
  const input = useCallback(
    (text) => {
      const latest = current();
      const item = latest.cards.find((c) => c.id === editing);
      if (!item || item.noteId) return;
      update(changeCard(latest, { ...item, text }), typing.current ? "continue" : "edit");
      typing.current = true;
    },
    [editing],
  );
  const blur = useCallback(() => setEditing(null), []);

  function changeView(next) {
    update({ ...board, view: next }, "navigate");
    focus();
  }
  function fitAll() {
    changeView(null);
  }
  useLayoutEffect(() => {
    const node = stage.current;
    function wheel(e) {
      if (e.target.closest("textarea") && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      if (gesture.current) return;
      const latest = current();
      const camera = latest.view || fit(latest.cards, size);
      const scale = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? size.h : 1;
      const dx = e.deltaX * scale,
        dy = e.deltaY * scale;
      const pinch = e.ctrlKey || e.metaKey;
      const notch = !dx && !e.shiftKey && (e.deltaMode || (dy && dy % 100 === 0));
      const next =
        pinch || notch
          ? zoomAt(
              camera,
              camera.z * Math.exp(-dy * (pinch ? 0.008 : 0.002)),
              world(local(e, node), camera, size),
            )
          : {
              ...camera,
              x: camera.x + (e.shiftKey ? dy || dx : dx) / camera.z,
              y: camera.y + (e.shiftKey ? 0 : dy) / camera.z,
            };
      update({ ...latest, view: next }, "wheel");
    }
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, [size]);

  function link(from = null) {
    reset(linking ? null : from);
    setLinking(!linking && board.cards.length > 1);
  }
  function finishLink(from, to) {
    if (!to || from === to) return;
    const next = connect(board, from, to);
    editBoard(next);
    reset(next.edges.find((e) => e.from === from && e.to === to)?.id);
  }
  function pointWire(e, from) {
    const target = cardId(document.elementFromPoint(e.clientX, e.clientY));
    const point = world(local(e, stage.current), view, size);
    const dest = target !== from && cards.get(target);
    const line = connector(cards.get(from), dest || { ...point, w: 0, h: 0 });
    setWire({ d: line.d, target: dest?.id });
    return dest?.id;
  }

  function pointerDown(e) {
    if (gesture.current || e.button > 1) return;
    const pan = space || e.button === 1;
    const port = e.target.closest(".cv-port");
    if (!pan && !port && e.target.closest("button,textarea,.cv-inspector")) return;
    e.preventDefault();
    focus();
    const el = e.target.closest("[data-card]");
    const item = cards.get(el?.dataset.card);
    if (item && (linking || port) && !pan) {
      if (linking && card && item !== card) {
        finishLink(card.id, item.id);
        return;
      }
      select(item.id);
      setLinking(true);
    } else if (!pan && !linking && edgeId(e.target)) {
      select(edgeId(e.target));
      return;
    }
    const kind =
      pan || !item ? "pan" : linking || port ? "link" : e.target.closest(".cv-resize") ? "resize" : "move";
    if (kind === "move" || kind === "resize") select(item.id);
    gesture.current = { kind, id: e.pointerId, point: local(e, stage.current), item, view };
    (el || stage.current).setPointerCapture(e.pointerId);
  }
  function pointerMove(e) {
    const g = gesture.current;
    if (!g) {
      if (linking && card) pointWire(e, card.id);
      return;
    }
    if (g.id !== e.pointerId) return;
    const point = local(e, stage.current);
    const dx = (point.x - g.point.x) / g.view.z,
      dy = (point.y - g.point.y) / g.view.z;
    if (!g.moved && Math.hypot(dx, dy) * g.view.z < 3) return;
    g.moved = true;
    const c = g.item;
    if (g.kind === "link") {
      g.target = pointWire(e, c.id);
      return;
    }
    if (g.kind === "pan") {
      g.draft = { view: { ...g.view, x: g.view.x - dx, y: g.view.y - dy } };
    } else {
      g.draft = {
        card: g.kind === "resize" ? resizeCard(c, c.w + dx, c.h + dy) : { ...c, x: c.x + dx, y: c.y + dy },
      };
    }
    setDraft(g.draft);
  }
  function pointerUp(e) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    pointerMove(e);
    stopGesture();
    if (g.kind === "link") {
      if (g.target) finishLink(g.item.id, g.target);
    } else if (g.draft?.card) {
      editBoard(changeCard(board, g.draft.card));
    } else if (g.draft?.view) {
      changeView(g.draft.view);
    } else if (g.kind === "pan" && !space && e.button === 0) reset();
  }
  function onDoubleClick(e) {
    if (linking || space || e.target.closest("textarea,button,[data-edge],.cv-inspector,.cv-resize")) return;
    const item = cards.get(cardId(e.target));
    if (item) activate(item);
    else add(null, world(local(e, stage.current), view, size));
  }
  function dragOver(e) {
    if (!e.dataTransfer.types.includes(dragType)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = e.dataTransfer.effectAllowed.startsWith("copy") ? "copy" : "move";
    setDropping(true);
  }
  function drop(e) {
    e.preventDefault();
    setDropping(false);
    const id = e.dataTransfer.getData(dragType);
    if (id && lookup.has(id)) add(id, world(local(e, stage.current), view, size));
  }

  function keyDown(e) {
    if (e.nativeEvent.isComposing || e.defaultPrevented) return;
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (editing) reset(editing);
      else reset();
      return;
    }
    if (panel) return;
    if (e.target.matches("textarea,input")) {
      if (e.key === "Enter" && mod) {
        e.preventDefault();
        reset(editing);
      }
      return;
    }
    if (e.altKey || gesture.current) return;
    if (mod && e.code === "KeyZ") {
      e.preventDefault();
      travel(e.shiftKey);
      return;
    }
    if (mod || (e.target.closest("button") && ["Enter", " "].includes(e.key))) return;
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const focused = cardId(e.target);
    if (move && card) {
      const step = e.shiftKey ? 20 : 2;
      editBoard(changeCard(board, { ...card, x: card.x + move[0] * step, y: card.y + move[1] * step }));
    } else if (e.code === "Space") setSpace(true);
    else if (e.code === "KeyT") add();
    else if (e.code === "KeyN") display("search");
    else if (e.code === "KeyL") link(card?.id);
    else if (e.code === "KeyF") fitAll();
    else if (e.key === "0") changeView(zoomAt(view, 1));
    else if (e.key === "-" || e.key === "_") changeView(zoomAt(view, view.z / 1.2));
    else if (e.key === "+" || e.key === "=") changeView(zoomAt(view, view.z * 1.2));
    else if (e.key === "Enter" && linking && focused) {
      if (!card) select(focused);
      else finishLink(card.id, focused);
    } else if (e.key === "Enter" && card) activate(card);
    else if (e.key === "Delete" || e.key === "Backspace") remove();
    else return;
    e.preventDefault();
  }

  const search = () => display("search");
  const text = () => add();
  const percent = Math.round(view.z * 100);
  return (
    <section className="canvas" aria-label="Холсты" onKeyDown={keyDown} onPointerDownCapture={flush}>
      <div className="cv-bar">
        <Tool
          name="Холсты"
          icon={Layers}
          className="cv-switch"
          aria-expanded={panel === "boards"}
          onClick={() => display("boards")}
        >
          <span>{board.name}</span>
          <ChevronDown size={14} />
        </Tool>
        <div className="cv-actions">
          <Tool name="Добавить заметку (N)" icon={FilePlus2} onClick={search}>
            <span>Заметка</span>
          </Tool>
          <Tool name="Добавить текст (T)" icon={StickyNote} onClick={text}>
            <span>Текст</span>
          </Tool>
          <Tool
            name="Соединить карточки (L)"
            icon={MoveUpRight}
            disabled={cards.size < 2}
            aria-pressed={linking}
            onClick={() => link()}
          >
            <span>Стрелка</span>
          </Tool>
        </div>
        <i />
        <Tool name="Отменить (⌘Z)" icon={Undo2} disabled={!canUndo} onClick={() => travel(false)} />
        <Tool name="Повторить (⇧⌘Z)" icon={Redo2} disabled={!canRedo} onClick={() => travel(true)} />
      </div>
      <div
        className="cv-stage"
        ref={stage}
        tabIndex={0}
        aria-label="Рабочая область"
        data-linking={linking}
        data-space={space}
        data-panning={!!draft?.view}
        data-dropping={dropping}
        style={{
          backgroundSize: grid + "px " + grid + "px",
          backgroundPosition: `${(start.x % grid) - grid / 2}px ${(start.y % grid) - grid / 2}px`,
        }}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onLostPointerCapture={() => {
          if (gesture.current) stopGesture();
        }}
        onPointerCancel={stopGesture}
        onPointerLeave={() => {
          if (!gesture.current) setWire(null);
        }}
        onDoubleClick={onDoubleClick}
        onFocus={(e) => {
          if (!linking && e.target.matches("[data-card],[data-edge]"))
            select(cardId(e.target) || edgeId(e.target));
        }}
        onClick={(e) => {
          if (e.target.closest("[data-open]")) activate(cards.get(cardId(e.target)));
        }}
        onDragOver={dragOver}
        onDrop={drop}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setDropping(false);
        }}
      >
        <div
          className="cv-world"
          style={{ transform: `translate(${start.x}px,${start.y}px) scale(${view.z})` }}
        >
          <Lines edges={board.edges} cards={cards} selected={selected} preview={wire?.d} />
          {[...cards.values()].map((item) => (
            <Card
              key={item.id}
              card={item}
              note={lookup.get(item.noteId)}
              selected={item.id === selected}
              editing={editing === item.id}
              target={wire?.target === item.id}
              onEdit={input}
              onBlur={blur}
            />
          ))}
        </div>
        {!cards.size && <Empty hasNotes={!!notes.length} text={text} search={search} />}
        {!draft && !linking && !space && (
          <Inspector
            {...{ card, edge, cards, view, size, remove, editing }}
            reverse={() => editBoard(connect(board, edge.to, edge.from))}
            edit={() => activate(card)}
            link={() => link(card.id)}
            paint={(color) => {
              if (card.color !== color) editBoard(changeCard(board, { ...card, color }));
              typing.current = false;
            }}
          />
        )}
        {dropping && <div className="cv-drop">Отпустите, чтобы добавить заметку</div>}
        {linking && (
          <div className="cv-float cv-instructions" role="status">
            {card ? "Выберите вторую карточку" : "Выберите первую карточку"}
            <Tool name="Отмена (Esc)" icon={X} size={15} onClick={() => reset()} />
          </div>
        )}
        <Tool
          className="cv-help-button"
          name="Управление холстом"
          icon={CircleHelp}
          onClick={() => display("help")}
        />
        <div className="cv-float cv-zoom">
          <Tool
            name="Уменьшить (−)"
            icon={Minus}
            disabled={view.z <= minZoom}
            onClick={() => changeView(zoomAt(view, view.z / 1.2))}
          />
          <Tool name="Масштаб 100% (0)" onClick={() => changeView(zoomAt(view, 1))}>
            {percent}%
          </Tool>
          <Tool
            name="Увеличить (+)"
            icon={Plus}
            disabled={view.z >= maxZoom}
            onClick={() => changeView(zoomAt(view, view.z * 1.2))}
          />
          <i />
          <Tool name="Вписать всё (F)" icon={Scan} onClick={fitAll} />
        </div>
      </div>
      {panel && (
        <Panel
          kind={panel}
          {...{ show, close, doc, board, switchBoard, saveName, notes, activeId }}
          add={add}
          remove={removeBoard}
        />
      )}
    </section>
  );
}
