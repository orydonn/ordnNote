import { test } from "node:test";
import assert from "node:assert/strict";
import { activeBoard, colors, makeCard, readCanvas } from "../src/app/canvas/board.js";
import { legacyShapes, noteShape } from "../src/app/canvas/legacy.js";
import { exampleWorkspace } from "../src/app/model.js";

test("legacy conversion preserves the studio scene and leaves both inputs untouched", () => {
  const { notes } = exampleWorkspace();
  const board = activeBoard(readCanvas(undefined, notes));
  const original = structuredClone({ board, notes });
  const shapes = legacyShapes(board, notes);
  assert.deepEqual(legacyShapes(board, notes), shapes);
  assert.deepEqual({ board, notes }, original);
  assert.deepEqual(legacyShapes({ cards: [], edges: [] }, []), []);
  const cards = shapes.filter((s) => s.type === "rectangle");
  assert.deepEqual(
    cards.map(({ id, x, y, width, height }) => [id, x, y, width, height]),
    board.cards.map(({ id, x, y, w, h }) => [id, x, y, w, h]),
  );
  assert.match(cards[0].label.text, /^Домашняя студия\n\nХочу разделить/);
  assert.deepEqual(
    shapes.filter((s) => s.type === "arrow").map((s) => [s.id, s.start.id, s.end.id]),
    board.edges.map((e) => [e.id, e.from, e.to]),
  );
});

test("stickers keep all text, including whitespace and empty strings, and distinct light-theme fills", () => {
  const cards = Object.keys(colors).map((color, i) => ({
    ...makeCard(null, -12.5 + 300 * i, 91.25),
    color,
    text: i ? "  строка\n\n[[Ссылка]] 📝 ".repeat(100) : "",
  }));
  const shapes = legacyShapes({ cards, edges: [] }, []);
  assert.equal(new Set(shapes.map((s) => s.backgroundColor)).size, cards.length);
  shapes.forEach((s, i) => {
    assert.equal(s.label.text, cards[i].text);
    assert.equal(s.fillStyle, "solid");
    assert.equal(s.link, undefined);
    assert.equal(s.customData, undefined);
    for (const channel of s.backgroundColor.slice(1).match(/../g)) assert.ok(parseInt(channel, 16) > 160);
  });
});

test("linked cards use the current title and excerpt, preserving links even when the note is missing", () => {
  const note = {
    id: "n8",
    group: "Дом",
    text: "# План\n#дом\n[[Проект]]\n\n- [ ] **См.** [[План|задачи]] <!-- ordn:doing -->\n\nСкрытая часть",
  };
  const card = { ...makeCard(note.id, -50, 25), text: "Старая подпись" };
  const board = { cards: [card], edges: [] };
  const [present] = legacyShapes(board, [note]);
  const [missing] = legacyShapes(board, []);
  assert.equal(present.label.text, "План\n\nСм. задачи");
  assert.equal(missing.label.text, "Заметка недоступна");
  for (const shape of [present, missing]) {
    assert.equal(shape.id, card.id);
    assert.equal(shape.link, "ordnnote://note/n8");
    assert.deepEqual(shape.customData, { noteId: note.id });
  }
  const first = noteShape(note, -50, 25);
  const second = noteShape(note, -50, 25);
  assert.ok(first.id && second.id && first.id !== second.id);
  assert.deepEqual(first, { ...present, id: first.id });
});

test("preview is optional and truncated without splitting a surrogate pair", () => {
  const note = { id: "n", text: "# Только заголовок", group: "" };
  assert.equal(noteShape(note, 0, 0).label.text, "Только заголовок");
  const text = "# Заголовок\n\nа" + "📎".repeat(200);
  const label = noteShape({ ...note, text }, 0, 0).label.text;
  assert.match(label, /^Заголовок\n\nа📎+…$/u);
  assert.ok([...label].length < 130);
});

test("arrows have local points, correct direction and a visible bend between overlapping cards", () => {
  const a = makeCard(null, 300, -20);
  const b = makeCard(null, -300, -20);
  const c = makeCard(null, 300, -20);
  const edges = [
    { id: "left", from: a.id, to: b.id },
    { id: "overlap", from: a.id, to: c.id },
    { id: "stale", from: a.id, to: "gone" },
  ];
  const shapes = legacyShapes({ cards: [a, b, c], edges }, []);
  const arrows = shapes.filter((s) => s.type === "arrow");
  assert.deepEqual(arrows.map((s) => s.id), ["left", "overlap"]);
  const [left, overlap] = arrows;
  assert.deepEqual(left.points[0], [0, 0]);
  assert.equal(left.x, a.x);
  assert.equal(left.x + left.points.at(-1)[0], b.x + b.w + 5);
  assert.equal(left.endArrowhead, "arrow");
  assert.ok(overlap.points.some(([, y]) => y + overlap.y < a.y - 5));
  assert.ok(overlap.points.flat().every(Number.isFinite));
});

test("distinct connections with a reused legacy id survive conversion with regenerateIds disabled", () => {
  const cards = [makeCard(), makeCard(null, 0, 300), makeCard(null, 0, -300)];
  const edges = cards.slice(1).map((card) => ({ id: "edge", from: cards[0].id, to: card.id }));
  const shapes = legacyShapes({ cards, edges }, []);
  assert.equal(new Set(shapes.map((s) => s.id)).size, 5);
  assert.deepEqual(shapes.filter((s) => s.type === "arrow").map((s) => s.end.id), [cards[1].id, cards[2].id]);
});
