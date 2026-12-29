import { title } from "../model.js";
import { connector, excerpt, makeCard } from "./board.js";

// Light-theme colors chosen to match the old canvas after Excalidraw's invert(93%) hue-rotate(180deg).
const palette = {
  note: { fill: "#d0e2f6", rim: "#a5bdda", ink: "#0d192a" },
  studio: { fill: "#c4ddf7", rim: "#75a1d0", ink: "#0d192a" },
  amber: { fill: "#e4d3bc", rim: "#b89770", ink: "#402509" },
  blue: { fill: "#b8d5f3", rim: "#70a2d4", ink: "#092041" },
  mint: { fill: "#bce0d4", rim: "#6ba695", ink: "#082b23" },
  lilac: { fill: "#d9d2f8", rim: "#ab95dc", ink: "#26184b" },
};

function noteLabel(note) {
  if (!note) return "Заметка недоступна";
  const name = title(note);
  const text = excerpt(note).text.replace(/[ \t\r\n]+/g, " ");
  if (!text) return name;
  const chars = [...text];
  if (chars.length <= 100) return `${name}\n\n${text}`;
  const preview = text.match(/^.{70,100}(?=\s)/u)?.[0] ?? chars.slice(0, 100).join("");
  return `${name}\n\n${preview}…`;
}

function cardShape(card, note) {
  const { id, x, y, w, h, noteId } = card;
  const color = noteId ? (card.studio ? "studio" : "note") : card.color;
  const { fill, rim, ink } = palette[color] ?? palette.amber;
  return {
    type: "rectangle",
    id,
    x,
    y,
    width: w,
    height: h,
    backgroundColor: fill,
    strokeColor: rim,
    fillStyle: "solid",
    strokeWidth: 1,
    roughness: 0,
    roundness: { type: 3, value: 12 },
    label: {
      text: noteId ? noteLabel(note) : card.text,
      strokeColor: ink,
      fontFamily: 2, // Helvetica
      fontSize: card.studio ? 18 : 16,
      textAlign: "left",
      verticalAlign: "middle",
    },
    ...(noteId && { link: "ordnnote://note/" + noteId, customData: { noteId } }),
  };
}

export function noteShape(note, x, y) {
  return cardShape(makeCard(note.id, x, y), note);
}

function arrowShape(id, from, to) {
  const { start, mid, end } = connector(from, to);
  const points = [[0, 0]];
  // Keep the outside bend for touching or overlapping cards.
  if (mid.x !== (start.x + end.x) / 2 || mid.y !== (start.y + end.y) / 2) {
    points.push([mid.x - start.x, mid.y - start.y]);
  }
  points.push([end.x - start.x, end.y - start.y]);
  return {
    type: "arrow",
    id,
    x: start.x,
    y: start.y,
    points,
    start: { id: from.id },
    end: { id: to.id },
    endArrowhead: "arrow",
    strokeColor: "#3f6a99",
    strokeWidth: 2,
    roughness: 0,
    roundness: { type: 2 },
  };
}

export function legacyShapes(board, notes) {
  const byId = new Map(notes.map((note) => [note.id, note]));
  const cards = new Map(board.cards.map((card) => [card.id, card]));
  const ids = new Set(cards.keys());
  const shapes = [];
  for (const edge of board.edges) {
    const from = cards.get(edge.from);
    const to = cards.get(edge.to);
    if (!from || !to || from === to) continue;
    // readCanvas deduplicates pairs, but two distinct edges can still have the same id.
    let id = edge.id;
    for (let i = 1; ids.has(id); i++) id = `${edge.id}-${i}`;
    ids.add(id);
    shapes.push(arrowShape(id, from, to));
  }
  // Excalidraw resolves bindings by id across the scene, so arrows can stay behind the cards.
  for (const card of board.cards) shapes.push(cardShape(card, byId.get(card.noteId)));
  return shapes;
}
