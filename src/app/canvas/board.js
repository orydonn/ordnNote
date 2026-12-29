import { withoutTaskStatus } from "../model.js";

export const colors = { amber: "Медовый", blue: "Голубой", mint: "Мятный", lilac: "Сиреневый" };
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const maxZoom = 3;
export const minZoom = 0.01;
const uid = () => crypto.randomUUID();
const array = (v) => (Array.isArray(v) ? v : []);
const key = (v) => typeof v === "string" && v.length > 0;
const coord = (v) => (Number.isFinite(v) ? clamp(v, -1e8, 1e8) : 0);

export function newBoard(name) {
  return { id: uid(), name, cards: [], edges: [], view: null };
}

export function makeCard(noteId, x = 0, y = 0) {
  const size = noteId ? { noteId, w: 274, h: 158 } : { text: "", color: "amber", w: 246, h: 124 };
  return { id: uid(), x, y, ...size };
}

function initial(notes) {
  const ids = new Set(notes.map((n) => n.id));
  const board = newBoard("Мой холст");
  if (ids.has("n0")) {
    board.name = "Студия";
    const main = { ...makeCard("n0", 0, 40), studio: true, w: 306, h: 280 };
    board.cards.push(main);
    const others = ["n1", "n2", "n3"].filter((id) => ids.has(id));
    others.forEach((id, i) => board.cards.push(makeCard(id, 434, 194 * i + (3 - others.length) * 55)));
    board.cards.push({
      ...makeCard(null, 26, 390),
      text: "Взять домой образцы дуба и сравнить их при свете настольной лампы.",
      w: 254,
      h: 118,
    });
    board.edges = board.cards.slice(1).map((c) => ({ id: uid(), from: main.id, to: c.id }));
  }
  return { active: board.id, boards: [board] };
}

export function resizeCard(card, w, h) {
  return {
    ...card,
    w: clamp(w, card.noteId ? 184 : 140, 1600),
    h: clamp(h, card.studio ? 260 : card.noteId ? 114 : 74, 1600),
  };
}

// A missing note may be archived. Keep its reference and layout so restoring it revives the card.
export function readCanvas(value, notes) {
  const boards = [];
  for (const raw of array(value?.boards)) {
    if (!key(raw?.id) || boards.some((b) => b.id === raw.id)) continue;
    const ids = new Set(),
      cards = [],
      edges = [];
    for (const c of array(raw.cards)) {
      if (!key(c?.id) || ids.has(c.id)) continue;
      ids.add(c.id);
      const data = key(c.noteId)
        ? { noteId: c.noteId, ...(c.studio && c.noteId === "n0" && { studio: true }) }
        : {
            text: typeof c.text === "string" ? c.text : "",
            color: key(c.color) && Object.hasOwn(colors, c.color) ? c.color : "amber",
          };
      cards.push(
        resizeCard({ id: c.id, x: coord(c.x), y: coord(c.y), ...data }, coord(c.w) || 274, coord(c.h) || 158),
      );
    }
    const pairs = new Set();
    for (const e of array(raw.edges)) {
      if (!key(e?.id) || ids.has(e.id) || !ids.has(e.from) || !ids.has(e.to) || e.from === e.to) continue;
      const pair = JSON.stringify([e.from, e.to].sort());
      if (pairs.has(pair)) continue;
      pairs.add(pair);
      edges.push({ id: e.id, from: e.from, to: e.to });
    }
    const v = raw.view;
    const view = Number.isFinite(v?.z)
      ? { x: coord(v.x), y: coord(v.y), z: clamp(v.z, minZoom, maxZoom) }
      : null;
    boards.push({ id: raw.id, name: key(raw.name) ? raw.name : "Мой холст", cards, edges, view });
  }
  if (!boards.length) return initial(notes);
  return { active: boards.some((b) => b.id === value.active) ? value.active : boards[0].id, boards };
}

export const activeBoard = (doc) => doc.boards.find((b) => b.id === doc.active);

export function excerpt(note) {
  const lines = withoutTaskStatus(note.text.trimStart().slice(0, 2048)).split(/\r?\n/).slice(1);
  const tags = /^#[\p{L}\p{N}_/-]+(?:\s+#[\p{L}\p{N}_/-]+)*\s*$/u.test(lines[0]) ? lines.shift() : "";
  if (/^\[\[.+\]\]\s*$/.test(lines[0])) lines.shift();
  const text = lines
    .join("\n")
    .trim()
    .split(/\n\s*\n|\n#{1,6} /, 1)[0]
    .replace(/^(?:#{1,6}|>|[-*+] (?:\[[xX ]\] )?)\s*/gm, "")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, name, alias) => alias || name)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*|~~|`|==/g, "")
    .replace(/(\d) (?=\d{3}\b|₽)/g, "$1\u00a0");
  return { text, tags };
}

export const center = (c) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2 });

// Cubic Bézier with tangents normal to the two card borders.
export function connector(a, b) {
  const p = center(a),
    q = center(b);
  const dx = q.x - p.x,
    dy = q.y - p.y;
  const gapX = Math.abs(dx) - (a.w + b.w) / 2,
    gapY = Math.abs(dy) - (a.h + b.h) / 2;
  // An arrow squeezed between touching cards would disappear under them. Route it along a free side.
  if (b.w && gapX < 16 && gapY < 16) {
    const above = Math.abs(dx) >= Math.abs(dy);
    const start = above ? { x: p.x, y: a.y } : { x: a.x + a.w, y: p.y };
    const end = above ? { x: q.x, y: b.y - 5 } : { x: b.x + b.w + 5, y: q.y };
    if (above && Math.abs(dx) < 40) {
      start.x -= 24;
      end.x += 24;
    }
    const outer = above ? Math.min(start.y, end.y) - 32 : Math.max(start.x, end.x) + 32;
    const c1 = above ? { ...start, y: outer } : { ...start, x: outer };
    const c2 = above ? { ...end, y: outer } : { ...end, x: outer };
    const d = `M${start.x} ${start.y} C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${end.x} ${end.y}`;
    const mid = {
      x: (start.x + 3 * c1.x + 3 * c2.x + end.x) / 8,
      y: (start.y + 3 * c1.y + 3 * c2.y + end.y) / 8,
    };
    return { d, start, end, mid };
  }
  const across = gapX >= gapY;
  const sign = Math.sign(across ? dx : dy) || 1;
  const bend = sign * Math.max(22, (across ? gapX : gapY) * 0.53);
  const offset = (d, length) => clamp(d * 0.26, -length * 0.3, length * 0.3);
  const start = across
    ? { x: p.x + (sign * a.w) / 2, y: p.y + offset(dy, a.h) }
    : { x: p.x + offset(dx, a.w), y: p.y + (sign * a.h) / 2 };
  const end = across
    ? { x: q.x - sign * (b.w / 2 + 5), y: q.y - offset(dy, b.h) }
    : { x: q.x - offset(dx, b.w), y: q.y - sign * (b.h / 2 + 5) };
  const move = (p, d) => (across ? [p.x + d, p.y] : [p.x, p.y + d]);
  const d = `M${start.x} ${start.y} C${move(start, bend)} ${move(end, -bend)} ${end.x} ${end.y}`;
  return { d, start, end, mid: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 } };
}
