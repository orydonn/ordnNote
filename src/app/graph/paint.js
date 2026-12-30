import { clamp } from "./layout.js";

export function nearest(list, x, y) {
  let best = null,
    near = Infinity;
  for (const p of list) {
    const d = (p.px - x) ** 2 + (p.py - y) ** 2;
    if (d < near && d <= Math.max(12, p.r + 4) ** 2) {
      near = d;
      best = p;
    }
  }
  return best;
}
function arrow(ctx, a, b) {
  const dx = b.px - a.px,
    dy = b.py - a.py,
    dist = Math.hypot(dx, dy);
  if (dist < a.r + b.r + 18) return;
  const x = dx / dist,
    y = dy / dist;
  const cx = b.px - (b.r + 5) * x,
    cy = b.py - (b.r + 5) * y;
  ctx.moveTo(cx - x * 6 - y * 3, cy - y * 6 + x * 3);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx - x * 6 + y * 3, cy - y * 6 - x * 3);
}
function dot(ctx, p, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(p.px, p.py, r, 0, Math.PI * 2);
  ctx.fill();
}
function renderLinks(ctx, scene, view, options, focus, amount, width, height) {
  const crowded = scene.edges.length > 200;
  const lines = new Path2D(),
    lit = new Path2D();
  const faint = clamp(1.4 * Math.sqrt(view.scale), 0.18, 1);
  for (const { a, b, both } of scene.edges) {
    if (
      Math.max(a.px, b.px) < 0 ||
      Math.min(a.px, b.px) > width ||
      Math.max(a.py, b.py) < 0 ||
      Math.min(a.py, b.py) > height
    )
      continue;
    const strong = focus === a || focus === b;
    const path = strong ? lit : lines;
    path.moveTo(a.px, a.py);
    path.lineTo(b.px, b.py);
    if (strong || (options.arrows && (!crowded || view.scale > 0.55))) {
      arrow(path, a, b);
      if (both) arrow(path, b, a);
    }
  }
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = "#91a9c5";
  ctx.globalAlpha = (crowded ? 0.38 : 0.5) * faint * (1 - 0.77 * amount);
  ctx.lineWidth = clamp(view.scale * 1.14, 0.65, 1.42);
  ctx.stroke(lines);
  if (focus) {
    ctx.globalAlpha = 0.5 + 0.46 * amount;
    ctx.strokeStyle = "#8bbefd";
    ctx.lineWidth = 1.6;
    ctx.stroke(lit);
  }
  ctx.globalAlpha = 1;
}
export function paint(canvas, scene, view, state) {
  const { activeId, options, focus, amount, matches, wire, hover, width, height } = state;
  const ctx = canvas.getContext("2d");
  const ratio = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
  if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const visible = [];
  const size = (clamp(Math.pow(view.scale, 0.7), 0.15, 1.6) * options.size) / 100;
  for (const p of scene.list) {
    p.px = p.x * view.scale + view.x;
    p.py = p.y * view.scale + view.y;
    p.hot = focus === p || hover === p;
    p.near = focus?.node.neighbors.has(p.id);
    p.match = matches?.has(p.id);
    p.active = p.id === activeId;
    p.r = Math.max(
      p.hot ? 6 : p.active || p.match ? 4 : 1.55,
      p.radius * size * (p.hot ? 1 + 0.24 * amount : 1),
    );
    if (p.px >= -32 && p.py >= -32 && p.px < width + 32 && p.py < height + 32) visible.push(p);
  }
  renderLinks(ctx, scene, view, options, focus, amount, width, height);
  if (wire) {
    ctx.beginPath();
    ctx.setLineDash([6, 5]);
    ctx.moveTo(wire.from.px, wire.from.py);
    ctx.lineTo(wire.x, wire.y);
    ctx.strokeStyle = "#92d9c0";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const p of visible) {
    const lit = p.hot || p.match;
    p.dim = !lit && (matches || (focus && !p.near));
    const accent = wire && p.hot ? "#94e4c3" : "#8dbeff";
    const fill =
      lit || p.active ? accent : p.near ? "#b5d7ff" : p.node.neighbors.size ? "#b9c9de" : "#71849d";
    ctx.globalAlpha = p.dim ? 0.24 : 1;
    if (p.r >= 3) dot(ctx, p, p.r + 1.6, "#17212e");
    if (lit || p.active) {
      dot(ctx, p, p.r + (p.hot ? 9 : 6), accent + "23");
      if (p.active || p.hot) {
        ctx.strokeStyle = accent + "a1";
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }
    dot(ctx, p, p.r, fill);
    if (p.pinned) {
      ctx.beginPath();
      ctx.arc(p.px, p.py, p.r * 0.48, 0, Math.PI * 2);
      ctx.strokeStyle = "#192b3e";
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  return visible;
}

// Only put readable captions in the DOM. Reserve space for higher-degree nodes
// first. Prefer a position below a point, avoiding lines leading to its neighbors.
export function captions(ctx, scene, visible, width, height, scale) {
  const font = clamp(14 * Math.pow(scale, 0.26), 11.5, 17);
  ctx.font = "475 " + font + "px Inter, system-ui";
  const crowded = visible.length > 110;
  const chosen = [];
  const rank = (p) => (p.hot ? 8e5 : p.match ? 7e5 : p.active ? 6e5 : p.near ? 5e5 : 0) + p.radius;
  const candidates = visible.filter(
    (p) => p.hot || p.active || p.match || p.near || (scale > 0.24 && (!crowded || scale > 0.45)),
  );
  candidates.sort((a, b) => rank(b) - rank(a));
  for (const p of candidates.slice(0, 160)) {
    if (chosen.length >= 90) break;
    const w = Math.min(192, Math.ceil(ctx.measureText(p.node.label.slice(0, 70)).width) + 10);
    const x = clamp(p.px, w / 2 + 6, width - w / 2 - 6);
    let best = null,
      score = Infinity;
    for (const dir of [1, -1]) {
      const y = p.py + dir * (p.r + font * 0.64 + 6);
      if (y < 10 || y > height - 10) continue;
      let cost = dir === 1 ? 0 : 1;
      if (chosen.some((b) => Math.abs(x - b.x) < (w + b.w) / 2 + 4 && Math.abs(y - b.y) < font + 7))
        cost += 500;
      if (
        !crowded &&
        visible.some(
          (b) => b !== p && Math.abs(x - b.px) < w / 2 + b.r + 3 && Math.abs(y - b.py) < font * 0.5 + b.r + 4,
        )
      )
        cost += 500;
      for (const id of p.node.neighbors) {
        const q = scene.points.get(id);
        const t = (y - p.py) / (q.py - p.py);
        if (t > 0 && t < 1 && Math.abs(p.px + t * (q.px - p.px) - x) < w * 0.5) cost += 2;
      }
      if (cost < score) {
        score = cost;
        best = { p, x, y, w, font };
      }
    }
    if (best && (score < 500 || p.hot)) chosen.push(best);
  }
  return chosen;
}
