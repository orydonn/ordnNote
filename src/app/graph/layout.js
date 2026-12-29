import { forceSimulation, forceLink, forceManyBody, forceCollide, forceX, forceY } from "d3-force";

const goldenAngle = Math.PI * (3 - Math.sqrt(5));
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const defaults = { distance: 130, repel: 100, size: 100, arrows: false, orphans: true, pins: [] };

export function options(saved) {
  const number = (key, lo, hi) => (Number.isFinite(saved?.[key]) ? clamp(saved[key], lo, hi) : defaults[key]);
  return {
    distance: number("distance", 70, 230),
    repel: number("repel", 20, 200),
    size: number("size", 55, 165),
    arrows: saved?.arrows === true,
    orphans: saved?.orphans !== false,
    pins: Array.isArray(saved?.pins)
      ? saved.pins.filter(
          (p) =>
            p &&
            typeof p.id === "string" &&
            Number.isFinite(p.x) &&
            Number.isFinite(p.y) &&
            Math.max(Math.abs(p.x), Math.abs(p.y)) < 1e6,
        )
      : [],
  };
}

export const radius = (node) => 5 + Math.min(13, 3.2 * Math.sqrt(node.incoming.size));

// Start with close neighbors close together, even before the solver's first frame.
// Every disconnected component has a separate seed. Folders and file order never
// constrain the forces, and an isolated note is not connected to a synthetic root.
export function layout(graph, settings, previous) {
  const pins = new Map(settings.pins.map((p) => [p.id, p]));
  const points = new Map(),
    list = [],
    edges = [];
  const sorted = graph.nodes
    .filter((n) => settings.orphans || n.neighbors.size)
    .sort((a, b) => b.neighbors.size - a.neighbors.size || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  let component = 0,
    restored = 0;
  for (const root of sorted) {
    if (points.has(root.id)) continue;
    const queue = [root];
    points.set(root.id, null);
    for (let i = 0; i < queue.length; i++) {
      for (const id of queue[i].neighbors) {
        if (points.has(id)) continue;
        points.set(id, null);
        queue.push(graph.byId.get(id));
      }
    }
    const a = (component - 1) * goldenAngle - 0.1;
    const d = Math.sqrt(list.length + component) * 72;
    const cx = d * Math.cos(a),
      cy = d * Math.sin(a);
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i],
        id = node.id;
      const pin = pins.get(id),
        prior = pin ?? previous?.get(id);
      if (prior) restored++;
      const angle = (queue.length <= 18 ? Math.PI / 3 : goldenAngle) * i + Math.PI / 2,
        dist = 69 * Math.sqrt(i);
      const p = {
        node,
        id,
        index: list.length,
        radius: radius(node),
        pinned: !!pin,
        x: prior?.x ?? cx + Math.cos(angle) * dist,
        y: prior?.y ?? cy + Math.sin(angle) * dist,
      };
      list.push(p);
      points.set(id, p);
    }
    component++;
  }
  for (const { from, to, both } of graph.edges) edges.push({ a: points.get(from), b: points.get(to), both });
  return { list, points, edges, restored };
}

export function inputs(scene) {
  const nodes = scene.list.map(({ x, y, pinned }) => (pinned ? { x, y, fx: x, fy: y } : { x, y }));
  const links = scene.edges.map((e) => ({ source: e.a.index, target: e.b.index }));
  return { nodes, links };
}

// d3 mutates its own private particles. Never mutate the Markdown index or store
// transient coordinates in the user's files.
export function physics({ nodes, links }, settings) {
  const large = nodes.length > 300;
  const repulsion = forceManyBody().theta(1.05).distanceMin(30);
  const linksForce = forceLink(links);
  const gravity = large ? Math.min(0.018, 0.52 / Math.sqrt(nodes.length)) : 0.045;
  const simulation = forceSimulation(nodes)
    .stop()
    .alphaDecay(large ? 0.062 : 0.046)
    .velocityDecay(0.36)
    .force("charge", repulsion)
    .force("links", linksForce)
    .force("x", forceX(0).strength(gravity))
    .force("y", forceY(0).strength(gravity * 1.52))
    .force("collision", forceCollide(large ? 22 : 55).strength(0.88));
  function adjust({ repel, distance }) {
    repulsion.strength(-8 * repel);
    linksForce.distance(distance);
  }
  adjust(settings);
  function change({ type, index, x, y, options }) {
    if (type === "adjust") adjust(options);
    if (type === "pin") {
      const p = nodes[index];
      p.fx = x;
      p.fy = y;
      if (x != null) {
        p.x = x;
        p.y = y;
        p.vx = p.vy = 0;
      }
    }
    simulation.alpha(Math.max(simulation.alpha(), type === "adjust" ? 0.48 : 0.22));
  }
  return {
    nodes,
    change,
    tick: (count = 1) => {
      simulation.tick(count);
      return simulation.alpha() > 0.003;
    },
  };
}

export function fit(list, width, height, max = 1.6) {
  if (!list.length) return { scale: 1, x: width / 2, y: height / 2 };
  let l = Infinity,
    r = -Infinity,
    t = Infinity,
    b = -Infinity;
  for (const p of list) {
    l = Math.min(l, p.x);
    r = Math.max(r, p.x);
    t = Math.min(t, p.y);
    b = Math.max(b, p.y);
  }
  const w = Math.min(105, width * 0.14),
    h = Math.min(110, height * 0.21);
  const scale = Math.min(
    max,
    Math.max(1, width - 2 * w) / Math.max(1, r - l),
    Math.max(1, height - 2 * h) / Math.max(1, b - t),
  );
  return { scale, x: width / 2 - ((l + r) * scale) / 2, y: height / 2 - 6 - ((t + b) * scale) / 2 };
}

export function zoomAt(view, x, y, factor, min) {
  const scale = clamp(view.scale * factor, min, 5);
  const ratio = scale / view.scale;
  return { scale, x: x + (view.x - x) * ratio, y: y + (view.y - y) * ratio };
}
