import { test } from "node:test";
import assert from "node:assert/strict";
import { exampleWorkspace } from "../src/app/model.js";
import { buildGraph, findNodes } from "../src/app/graph/index.js";
import { layout, defaults, fit, zoomAt, physics, inputs, options } from "../src/app/graph/layout.js";
import { captions, nearest } from "../src/app/graph/paint.js";

const note = (id, body = "", name = id) => ({ id, text: "# " + name + "\n\n" + body, group: "Проект" });
const sample = buildGraph(exampleWorkspace().notes);

test("wiki edges match editor targets, skip inline, fenced and indented code, escaped and missing links", () => {
  const source = note(
    "A",
    [
      "[[  И\u0306ога | гимнастика ]] [[ЙОГА]] [[A]] [[нет]]",
      "\\[[B]] `[[B]]` ``[[B]]``",
      "",
      "    [[B]]",
      "",
      "```md",
      "[[B]]",
      "```",
      "> ~~~js",
      "> [[B]]",
      "> ~~~",
      "",
      "- [[C|пример]]",
    ].join("\r\n"),
  );
  const target = note("first", "[[a]]", "Йога");
  const dup = note("second", "", "йога");
  const graph = buildGraph([source, target, dup, note("B"), note("C")]);
  assert.deepEqual([...graph.byId.get("A").outgoing], ["first", "C"]);
  assert.deepEqual([...graph.byId.get("A").incoming], ["first"]);
  assert.equal(graph.byId.get("B").neighbors.size, 0);
  assert.equal(graph.byId.get("second").neighbors.size, 0);
  assert.deepEqual(graph.edges, [
    { from: "A", to: "first", both: true },
    { from: "A", to: "C", both: false },
  ]);
  assert.equal(buildGraph([source, dup]).edges[0].to, "second");
  source.text = "# A\n\n[[B]]";
  assert.equal(buildGraph([source, dup]).edges.length, 0);
});

test("one graph retains all real links including cycles, an isolate is optional", () => {
  const scene = layout(sample, defaults);
  assert.equal(scene.points.size, 13);
  assert.equal(scene.edges.length, 16);
  for (const { a, b, both } of scene.edges) {
    assert.ok(a.node.outgoing.has(b.id));
    assert.equal(b.node.outgoing.has(a.id), both);
  }
  assert.ok(scene.points.get("n0").radius > scene.points.get("n8").radius);
  assert.deepEqual(
    findNodes(sample, "СТУДИЯ свет").map((n) => n.id),
    ["n1"],
  );
  const graph = buildGraph([note("a", "[[b]]"), note("b"), note("c")]);
  assert.equal(layout(graph, defaults).points.size, 3);
  assert.equal(layout(graph, { ...defaults, orphans: false }).points.size, 2);
  assert.deepEqual(options({ mode: "tree", centerId: "n1" }), defaults);
  assert.equal(options({ pins: [{}, null, { id: "a", x: 1, y: "1" }] }).pins.length, 0);
  assert.ok(fit([], 520, 480).scale > 0);
});
test("links are explicit, not inferred from tags, folders, repeated text or file order", () => {
  const a = note("a", "b #проект"),
    b = note("b", "a #проект");
  assert.equal(buildGraph([a, b]).edges.length, 0);
  const links = [note("a", "[[b]]"), b, note("c")];
  const positions = (notes) => layout(buildGraph(notes), defaults).list.map(({ x, y, id }) => [id, x, y]);
  assert.deepEqual(positions(links), positions([...links].reverse().map((n) => ({ ...n, group: n.id }))));
});
test("search the complete graph path and qualify only duplicate captions", () => {
  const graph = buildGraph([
    { ...note("a", "", "План"), group: "Дом/Этаж/Кухня" },
    { ...note("b", "", "ПЛАН"), group: "Дом/Этаж/Холл" },
    { ...note("c", "", "Смета"), group: "Дом/Этаж/Кухня" },
  ]);
  assert.deepEqual(graph.nodes.map((n) => n.label), ["Дом/Этаж/Кухня/План", "Дом/Этаж/Холл/ПЛАН", "Смета"]);
  assert.deepEqual(findNodes(graph, "дом/этаж/кухня/план").map((n) => n.id), ["a"]);
  assert.deepEqual(findNodes(graph, "этаж/холл пл").map((n) => n.id), ["b"]);
  assert.deepEqual(findNodes(graph, "кухня/смета").map((n) => n.id), ["c"]);
});
test("deterministic simulation settles and leaves graph data immutable", () => {
  const scene = layout(sample, defaults);
  const initial = inputs(scene);
  const run = () => {
    const sim = physics(inputs(scene), defaults);
    assert.equal(sim.tick(150), false);
    return sim.nodes.map(({ x, y }) => ({ x, y }));
  };
  const points = run();
  assert.deepEqual(points, run());
  assert.deepEqual(inputs(scene), initial);
  for (const [w, h] of [
    [900, 740],
    [495, 480],
  ]) {
    const view = fit(points, w, h);
    for (const p of points) {
      const x = p.x * view.scale + view.x,
        y = p.y * view.scale + view.y;
      assert.ok(x > 50 && x < w - 50 && y > 40 && y < h - 40);
    }
  }
});
test("dragging moves neighbors, pins hold and releasing lets forces settle", () => {
  const scene = layout(sample, defaults),
    solver = physics(inputs(scene), defaults);
  solver.tick(150);
  const a = solver.nodes[scene.points.get("n0").index],
    b = solver.nodes[scene.points.get("n1").index];
  const before = b.x;
  solver.change({ type: "pin", index: a.index, x: 300, y: -50 });
  solver.tick(50);
  assert.equal(a.x, 300);
  assert.notEqual(b.x, before);
  solver.change({ type: "pin", index: a.index, x: null, y: null });
  solver.change({ type: "adjust", options: { ...defaults, repel: 130 } });
  assert.equal(solver.tick(150), false);
  assert.notEqual(a.x, 300);
  const restored = layout(sample, { ...defaults, pins: [{ id: "n0", x: 18, y: 23 }] });
  const fixed = physics(inputs(restored), defaults);
  fixed.tick(120);
  assert.equal(fixed.nodes[restored.points.get("n0").index].y, 23);
});
test("zoom anchors the cursor, hit testing picks the nearest visible circle", () => {
  const view = { scale: 1.5, x: -12, y: 33 };
  const next = zoomAt(view, 102, 244, 10, 0.1);
  assert.equal(next.scale, 5);
  assert.ok(Math.abs((102 - next.x) / next.scale - (102 - view.x) / view.scale) < 1e-8);
  assert.ok(Math.abs((244 - next.y) / next.scale - (244 - view.y) / view.scale) < 1e-8);
  assert.equal(zoomAt(view, 0, 0, 0.001, 0.1).scale, 0.1);
  const dots = [
    { px: 0, py: 0, r: 5 },
    { px: 12, py: 0, r: 4 },
  ];
  assert.equal(nearest(dots, 8, 1), dots[1]);
  assert.equal(nearest(dots, 100, 100), null);
});
test("large graph traverses a deep chain iteratively and keeps label count bounded", () => {
  const n = 6000;
  const graph = buildGraph(
    Array.from({ length: n }, (_, i) => note(String(i), i ? "[[" + (i - 1) + "]]" : "")),
  );
  const scene = layout(graph, defaults);
  assert.equal(scene.list.length, n);
  assert.equal(scene.edges.length, n - 1);
  const points = scene.list.map((p, i) => ({ ...p, px: (i % 80) * 10, py: Math.floor(i / 80) * 10 }));
  points[567].hot = true;
  const labels = captions({ measureText: () => ({ width: 50 }) }, scene, points, 800, 760, 0.12);
  assert.equal(labels.length, 1);
  assert.equal(labels[0].p.id, points[567].id);
});

test("dropped cards link canvases to notes by id, ignoring deleted, unreachable and duplicate destinations", () => {
  const drawing = { id: "sketch", text: "# План", group: "Папка", kind: "canvas" };
  const target = { id: "doc", text: "# Новое название", group: "Папка" };
  const link = "ordnnote://note/doc";
  const graph = (elements) => buildGraph([{ ...drawing, drawing: JSON.stringify({ elements }) }, target]);
  assert.deepEqual(
    graph([{ link }, { link }, { link: "ordnnote://note/sketch" }, { link: "ordnnote://note/absent" }]).edges,
    [{ from: "sketch", to: "doc", both: false }],
  );
  assert.equal(graph([{ link, isDeleted: true }, { link: "https://example.com/doc" }]).edges.length, 0);
  assert.equal(buildGraph([{ ...drawing, drawing: "{" + link }, target]).edges.length, 0);
});
