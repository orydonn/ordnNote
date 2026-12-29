import { test } from "node:test";
import assert from "node:assert/strict";
import { exampleWorkspace } from "../src/app/model.js";
import {
  activeBoard,
  center,
  changeCard,
  connect,
  connector,
  excerpt,
  findNotes,
  fit,
  makeCard,
  maxZoom,
  minZoom,
  newBoard,
  place,
  readCanvas,
  removeItem,
  replaceBoard,
  resizeCard,
  reveal,
  screen,
  world,
  zoomAt,
} from "../src/app/canvas/board.js";

const { notes } = exampleWorkspace();
const small = { w: 495, h: 432 };
const full = { w: 900, h: 692 };
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} ≠ ${b}`);

test("empty vault and personal notes start with an empty board, saved boards take precedence over demo", () => {
  const empty = readCanvas(undefined, []);
  assert.equal(empty.boards.length, 1);
  assert.deepEqual(activeBoard(empty).cards, []);
  assert.deepEqual(activeBoard(readCanvas(undefined, notes.slice(4))).cards, []);
  assert.deepEqual(readCanvas(empty, notes), empty);
});

test("studio demo stores note ids only, survives archive and reopens without adding cards", () => {
  const doc = readCanvas(undefined, notes);
  const { cards, edges } = activeBoard(doc);
  assert.deepEqual(
    cards.filter((c) => c.noteId).map((c) => c.noteId),
    ["n0", "n1", "n2", "n3"],
  );
  assert.equal(edges.length, 4);
  for (const card of cards.filter((c) => c.noteId)) {
    assert.ok(!("text" in card));
    assert.ok(!("title" in card));
  }
  assert.ok(!JSON.stringify(doc).includes("Домашняя студия"));
  const archived = readCanvas(JSON.parse(JSON.stringify(doc)), []);
  assert.deepEqual(archived, doc);
  assert.deepEqual(readCanvas(archived, notes), doc);
  const [partial] = readCanvas(undefined, [notes[0]]).boards;
  assert.equal(partial.cards.length, 2);
  assert.equal(partial.edges.length, 1);
});

test("invalid saved geometry, stale content, duplicate ids and dangling edges are repaired on read", () => {
  const bad = {
    active: "missing",
    boards: [
      null,
      {
        id: "a",
        name: "План",
        view: { x: Infinity, z: 99 },
        cards: [
          null,
          { id: "1", noteId: "n0", text: "outdated", x: NaN, y: "2", w: -1 },
          { id: "1" },
          { id: "2", text: "OK", color: "__proto__" },
        ],
        edges: [
          null,
          { id: "1", from: "1", to: "2" },
          { id: "bad", from: "x", to: "1" },
          { id: "self", from: "2", to: "2" },
          { id: "ok", from: "1", to: "2" },
          { id: "reverse", from: "2", to: "1" },
        ],
      },
      { id: "a" },
    ],
  };
  const clean = readCanvas(bad, notes);
  const b = activeBoard(clean);
  assert.equal(b.id, "a");
  assert.equal(clean.boards.length, 1);
  assert.deepEqual(b.view, { x: 0, y: 0, z: maxZoom });
  assert.equal(b.cards.length, 2);
  assert.equal(b.cards[0].x, 0);
  assert.equal(b.cards[0].text, undefined);
  assert.equal(b.cards[1].color, "amber");
  assert.deepEqual(
    b.edges.map((e) => e.id),
    ["ok"],
  );
  assert.deepEqual(readCanvas(clean, notes), clean);
});

test("board changes remain local, removing a card prunes only its incident arrows", () => {
  const original = readCanvas(undefined, notes);
  const board = activeBoard(original);
  const second = newBoard("Задачи");
  const extra = makeCard("n1");
  const text = makeCard();
  second.cards.push(extra, text);
  const doc = { active: second.id, boards: [board, second] };
  const moved = changeCard(second, { ...extra, x: -13500 });
  const result = replaceBoard(doc, moved);
  assert.equal(result.boards[0], board);
  assert.equal(result.boards[1].cards[0].x, -13500);
  assert.equal(second.cards[0].x, 0);
  const pruned = removeItem(board, board.cards[1].id);
  assert.equal(pruned.edges.length, board.edges.length - 1);
  assert.equal(pruned.cards.length, board.cards.length - 1);
  assert.deepEqual(removeItem(board, board.cards[0].id).edges, []);
  assert.equal(board.cards.length, 5);
  assert.deepEqual(readCanvas(result, notes), result);
});

test("connect rejects self/dangling links and flips a pair in place without duplicates", () => {
  const board = newBoard("Проект");
  const a = makeCard(),
    b = makeCard();
  board.cards.push(a, b);
  assert.equal(connect(board, a.id, a.id), board);
  assert.equal(connect(board, a.id, "missing"), board);
  const linked = connect(board, a.id, b.id);
  assert.equal(connect(linked, a.id, b.id), linked);
  const reversed = connect(linked, b.id, a.id);
  assert.deepEqual(reversed.edges, [{ ...linked.edges[0], from: b.id, to: a.id }]);
  assert.deepEqual(removeItem(reversed, reversed.edges[0].id), board);
});

test("search considers title, folder, and body, preferring current note when blank", () => {
  assert.equal(findNotes(notes, "", "n3")[0].id, "n3");
  assert.equal(findNotes(notes, "  свет И ЦВЕТ ", "n0")[0].id, "n1");
  assert.ok(findNotes(notes, "студия", null).some((n) => n.id === "n3"));
  assert.equal(findNotes(notes, "столешницу", null)[0].id, "n0");
  assert.equal(findNotes(notes, "xyzxyz", null).length, 0);
  assert.equal(excerpt({ text: "# Имя\n\n- [ ] Работа <!-- ordn:doing -->" }).text, "Работа");
  assert.ok(excerpt(notes[0]).text.startsWith("Хочу разделить"));
  assert.equal(excerpt(notes[0]).tags, "#дом #интерьер");
  assert.deepEqual(excerpt({ text: "# Имя\n\n**См.** [[План|задачи]]" }), { text: "См. задачи", tags: "" });
});

test("fit shows all card bounds within the narrow and native viewports", () => {
  const { cards } = activeBoard(readCanvas(undefined, notes));
  for (const size of [small, full]) {
    const view = fit(cards, size);
    for (const card of cards) {
      const start = screen(card, view, size);
      assert.ok(start.x >= 29.99 && start.y >= 30.99);
      assert.ok(start.x + card.w * view.z <= size.w - 29.99 && start.y + card.h * view.z <= size.h - 62.99);
    }
  }
  assert.deepEqual(fit([], small), { x: 0, y: 0, z: 1 });
});

test("zoom anchors the cursor, including both limits and non-zero origin", () => {
  const view = { x: -483, y: 761, z: 0.7 };
  const pointer = { x: 431.2, y: 119.5 };
  const anchor = world(pointer, view, small);
  for (const z of [0.0001, 0.45, 1, 2, 900]) {
    const next = zoomAt(view, z, anchor);
    assert.ok(next.z <= maxZoom && next.z >= minZoom);
    const after = screen(anchor, next, small);
    close(after.x, pointer.x);
    close(after.y, pointer.y);
  }
  assert.deepEqual(zoomAt(view, 1), { ...view, z: 1 });
});

test("auto-placement avoids existing cards, exact placement respects the drop, reveal keeps editing in reach", () => {
  const cards = [];
  const p = { x: 125.75, y: -654.5 };
  for (let i = 0; i < 32; i++) {
    const c = place(makeCard(i % 2 ? "n0" : null), cards, p);
    for (const other of cards) {
      assert.ok(
        other.x >= c.x + c.w || other.x + other.w <= c.x || other.y >= c.y + c.h || other.y + other.h <= c.y,
      );
    }
    cards.push(c);
  }
  assert.deepEqual(center(place(makeCard("n1"), [], p)), p);
  const c = resizeCard(cards.at(-1), 775, 600);
  const view = reveal(c, { ...p, z: 3 }, small);
  const start = screen(c, view, small);
  assert.ok(start.x >= 23.99 && start.y >= 61.99);
  assert.ok(start.x + c.w * view.z <= small.w - 23.99 && start.y + c.h * view.z <= small.h - 61.99);
});

test("curves meet horizontal and vertical borders for both directions and tolerate overlapping cards", () => {
  const a = makeCard("n1", -205, 107);
  const b = { ...a, x: 404 };
  const c = { ...a, y: 724 };
  assert.equal(connector(a, b).start.x, a.x + a.w);
  assert.equal(connector(a, b).end.x, b.x - 5);
  assert.equal(connector(b, a).end.x, a.x + a.w + 5);
  assert.equal(connector(a, c).start.y, a.y + a.h);
  assert.equal(connector(a, c).end.y, c.y - 5);
  assert.equal(connector(c, a).end.y, a.y + a.h + 5);
  assert.doesNotMatch(connector(a, a).d, /NaN|Infinity/);
  assert.ok(connector(a, { ...a, x: a.x + 100 }).mid.y < a.y);
  assert.ok(connector(a, { ...a, y: a.y + 80 }).mid.x > a.x + a.w);
});
