import { clamp, fit, layout, zoomAt } from "./layout.js";
import { captions, nearest, paint } from "./paint.js";
import { solve } from "./solver.js";

// One session's positions only. A view change should not reshuffle the library.
let lastSession;
function signature(scene, options) {
  return JSON.stringify([
    options.distance,
    options.repel,
    options.pins,
    scene.list.map((p) => p.id),
    scene.edges.map((edge) => [edge.a.index, edge.b.index]),
  ]);
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function mountGraph(el, initial, events) {
  const canvas = el.querySelector("canvas"),
    labels = el.querySelector(".graph-labels");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scene = layout(initial.graph, initial.options, lastSession?.positions);
  const buttons = new Map();
  let props = initial;
  let width = el.clientWidth,
    height = el.clientHeight;
  let base = fit(scene.list, width, height),
    view = base,
    fitting = true;
  let tracking;
  const cached = lastSession?.signature === signature(scene, props.options);
  if (cached && !lastSession.fitting) {
    const old = lastSession.view;
    view = {
      ...old,
      x: old.x + (width - lastSession.width) / 2,
      y: old.y + (height - lastSession.height) / 2,
    };
    fitting = false;
  }
  let visible = [],
    drag = null,
    hover = null,
    wire = null,
    peekTimer;
  let raf,
    motion,
    amount = 0,
    previousFocus = null,
    lastRatio;
  const get = (id) => scene.points.get(id);
  const at = (e) => {
    const rect = el.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * width) / rect.width,
      y: ((e.clientY - rect.top) * height) / rect.height,
    };
  };
  const hit = (e, pt = at(e)) =>
    get(e.target.closest(".graph-node")?.dataset.id) ?? nearest(visible, pt.x, pt.y);
  function invalidate() {
    if (!raf) raf = requestAnimationFrame(redraw);
  }
  function redraw(now) {
    raf = null;
    if (motion) {
      const t = clamp((now - motion.start) / 240, 0, 1);
      const mix = (k) => motion.to[k] + (motion.from[k] - motion.to[k]) * (1 - t) ** 3;
      view = { x: mix("x"), y: mix("y"), scale: mix("scale") };
      if (t < 1) invalidate();
      else motion = null;
    }
    el.dataset.camera = motion ? "moving" : "idle";
    const focus = wire?.from ?? hover ?? get(props.focusId);
    const target = focus ? 1 : 0;
    amount = reduced || Math.abs(amount - target) < 0.025 ? target : amount + (target - amount) * 0.36;
    if (amount !== target) invalidate();
    previousFocus = focus ?? (amount > 0 ? previousFocus : null);
    visible = paint(canvas, scene, view, {
      ...props,
      width,
      height,
      wire,
      focus: previousFocus,
      amount,
      hover,
    });
    const layout = captions(canvas.getContext("2d"), scene, visible, width, height, view.scale);
    const keep = new Set();
    for (const { p, x, y, w, font } of layout) {
      keep.add(p.id);
      let button = buttons.get(p.id);
      if (!button) {
        button = document.createElement("button");
        button.className = "graph-node";
        button.type = "button";
        button.dataset.id = p.id;
        button.setAttribute("aria-label", p.node.label);
        const label = document.createElement("span");
        label.textContent = p.node.label;
        button.appendChild(label);
        labels.appendChild(button);
        buttons.set(p.id, button);
      }
      button.style.transform = "translate3d(" + p.px + "px," + p.py + "px,0)";
      button.dataset.tone = p.dim
        ? "dim"
        : p.hot || p.active || p.match
          ? "bright"
          : p.near
            ? "near"
            : "plain";
      if (p.active) button.setAttribute("aria-current", "page");
      const label = button.firstChild;
      label.style.cssText =
        "width:" +
        w +
        "px;font-size:" +
        font +
        "px;left:" +
        (x - p.px + 13) +
        "px;top:" +
        (y - p.py + 13) +
        "px";
    }
    for (const [id, b] of buttons)
      if (!keep.has(id)) {
        b.remove();
        buttons.delete(id);
      }
    const ratio = Math.max(1, Math.round(view.scale * 100));
    if (ratio !== lastRatio) {
      events.percent(ratio);
      lastRatio = ratio;
    }
  }
  function unpeek() {
    clearTimeout(peekTimer);
    events.peek(null);
  }
  // Keep the preview off the node and its immediate neighborhood. On a
  // crowded canvas, prefer covering unrelated notes over hiding the link.
  function locate(p) {
    let best,
      score = Infinity;
    for (const dx of [-134, 28, -296, 95, -363])
      for (const dy of [-212, 54, -80, -280, 125]) {
        const x = clamp(p.px + dx, 10, width - 278),
          y = clamp(p.py + dy, 10, height - 184);
        let cost = Math.hypot(x + 134 - p.px, y + 81 - p.py);
        for (const q of visible) {
          if (q.px < x - 60 || q.px > x + 328 || q.py < y - 39 || q.py > y + 201) continue;
          cost += q === p ? 1e6 : p.node.neighbors.has(q.id) ? 2000 : 160;
        }
        if (cost < score) {
          score = cost;
          best = { id: p.id, x, y };
        }
      }
    return best;
  }
  function pointTo(p) {
    if (hover === p) return;
    hover = p;
    unpeek();
    if (p && !drag && !props.linking && !props.blocked) {
      peekTimer = setTimeout(() => {
        if (hover === p) events.peek(locate(p));
      }, 630);
    }
    el.style.cursor = drag?.moved ? "grabbing" : props.linking ? "crosshair" : p ? "pointer" : "grab";
    invalidate();
  }
  function autoFrame(moving) {
    if (fitting) {
      base = fit(scene.list, width, height);
      view = base;
    }
    if (tracking) {
      const target = motion?.to ?? view;
      target.x = width / 2 - tracking.x * target.scale;
      target.y = height / 2 - tracking.y * target.scale;
    }
    el.dataset.moving = String(moving);
    invalidate();
  }
  const engine = solve(scene, props.options, autoFrame, reduced, cached);
  const observer = new ResizeObserver(() => {
    if (width === el.clientWidth && height === el.clientHeight) return;
    motion = null;
    view = { ...view, x: view.x + (el.clientWidth - width) / 2, y: view.y + (el.clientHeight - height) / 2 };
    width = el.clientWidth;
    height = el.clientHeight;
    base = fit(scene.list, width, height);
    if (fitting) view = base;
    unpeek();
    invalidate();
  });
  observer.observe(el);
  function move(to, animate = true) {
    unpeek();
    tracking = null;
    fitting = false;
    motion = null;
    if (animate && !reduced) motion = { from: view, to, start: performance.now() };
    else view = to;
    invalidate();
  }
  function zoom(factor, pt = { x: width / 2, y: height / 2 }, animate = true) {
    const from = animate && motion ? motion.to : view;
    move(zoomAt(from, pt.x, pt.y, factor, Math.min(0.15, base.scale * 0.6)), animate);
  }
  function showAll(animate = true) {
    base = fit(scene.list, width, height);
    move(base, animate);
    fitting = true;
  }
  function jump(id, around = false) {
    const origin = get(id);
    if (!origin) return;
    if (around) {
      move(fit([origin, ...Array.from(origin.node.neighbors, get)], width, height, 1.9));
    } else {
      const k = clamp(Math.max(1.05, view.scale), 0.2, 2);
      move({ x: width / 2 - origin.x * k, y: height / 2 - origin.y * k, scale: k });
      tracking = origin;
    }
  }
  function pin(p, x, y) {
    engine.change({ type: "pin", index: p.index, x, y });
    if (x != null) {
      p.x = x;
      p.y = y;
    }
    invalidate();
  }
  function down(e) {
    if (e.button !== 0 || drag || props.blocked) return;
    const pt = at(e),
      p = hit(e, pt);
    unpeek();
    motion = null;
    drag = { pt, view, p, pointer: e.pointerId, x: p?.x, y: p?.y, link: p && e.shiftKey, moved: false };
    el.setPointerCapture(e.pointerId);
    el.focus({ preventScroll: true });
    e.preventDefault();
  }
  function dropTarget(e, pt) {
    const target = document.elementFromPoint(e.clientX, e.clientY);
    return get(target?.closest(".graph-node")?.dataset.id) ?? nearest(visible, pt.x, pt.y);
  }
  function pointer(e) {
    const pt = at(e);
    if (!drag) {
      pointTo(hit(e, pt));
      return;
    }
    if (e.pointerId !== drag.pointer) return;
    if (!drag.moved && distance(drag.pt, pt) < 4) return;
    drag.moved = true;
    tracking = null;
    fitting = false;
    const dx = pt.x - drag.pt.x,
      dy = pt.y - drag.pt.y,
      p = drag.p;
    if (drag.link) {
      const q = dropTarget(e, pt);
      wire = { from: p, x: q?.px ?? pt.x, y: q?.py ?? pt.y };
      pointTo(q);
      el.style.cursor = "crosshair";
    } else if (p) {
      pointTo(p);
      el.style.cursor = "grabbing";
      pin(p, drag.x + dx / view.scale, drag.y + dy / view.scale);
    } else {
      pointTo(null);
      el.style.cursor = "grabbing";
      view = { ...drag.view, x: drag.view.x + dx, y: drag.view.y + dy };
    }
    invalidate();
  }
  function up(e, cancel = false) {
    if (!drag || drag.pointer !== e.pointerId) return;
    const { p, link, moved } = drag;
    const q = link && moved && !cancel ? dropTarget(e, at(e)) : null;
    drag = null;
    wire = null;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    if (p && moved && !link) {
      if (p.pinned) events.pin(p, true);
      else pin(p, null, null);
    }
    el.style.cursor = "grab";
    pointTo(null);
    if (!cancel) {
      if (link && moved && q && q !== p) events.connect(p.id, q.id);
      if (!moved) {
        if (p) events.activate(p.id);
        else events.dismiss();
      }
    }
    invalidate();
  }
  function menu(e) {
    e.preventDefault();
    const p = hit(e);
    if (p) {
      pointTo(null);
      events.menu({ ...at(e), id: p.id });
    }
  }
  function keys(e) {
    if (props.blocked || e.metaKey || e.altKey || e.ctrlKey) return;
    const dx = { ArrowLeft: 1, ArrowRight: -1 }[e.key] || 0;
    const dy = { ArrowUp: 1, ArrowDown: -1 }[e.key] || 0;
    if (dx || dy) {
      const n = e.shiftKey ? 160 : 60;
      move({ ...view, x: view.x + dx * n, y: view.y + dy * n }, false);
    } else if (["+", "="].includes(e.key)) zoom(1.28);
    else if (e.key === "-") zoom(1 / 1.28);
    else if (e.key === "0" || e.code === "KeyF") showAll();
    else if (e.key === "Enter" && e.target === el && props.focusId) events.activate(props.focusId);
    else if (e.key === "Escape" && drag) up({ pointerId: drag.pointer }, true);
    else return;
    e.preventDefault();
  }
  const listeners = {
    pointerdown: down,
    pointermove: pointer,
    pointerup: (e) => up(e),
    pointercancel: (e) => up(e, true),
    lostpointercapture: (e) => up(e, true),
    pointerleave: () => {
      if (!drag) pointTo(null);
    },
    click: (e) => {
      if (!e.detail && e.target.closest(".graph-node"))
        events.activate(e.target.closest(".graph-node").dataset.id);
    },
    focusin: (e) => {
      const p = get(e.target.dataset.id);
      if (p) pointTo(p);
    },
    focusout: () => pointTo(null),
    contextmenu: menu,
    keydown: keys,
    wheel: (e) => {
      e.preventDefault();
      if (drag || props.blocked) return;
      pointTo(null);
      const delta = e.deltaY * (e.deltaMode ? 16 : 1);
      zoom(Math.exp(clamp(-delta * (e.ctrlKey ? 0.012 : 0.0025), -0.55, 0.55)), at(e), false);
    },
  };
  for (const [name, fn] of Object.entries(listeners)) el.addEventListener(name, fn, { passive: false });
  el.focus({ preventScroll: true });
  invalidate();
  return {
    zoom,
    jump,
    showAll,
    resetScale: () => zoom(1 / (motion?.to ?? view).scale),
    focus: () => el.focus({ preventScroll: true }),

    togglePin(id) {
      const p = get(id);
      if (p) events.pin(p, !p.pinned);
    },
    update(next) {
      const a = props.options,
        b = next.options;
      if (a.repel !== b.repel || a.distance !== b.distance) engine.change({ type: "adjust", options: b });
      if (a.pins !== b.pins) {
        const anchors = new Map(b.pins.map((p) => [p.id, p]));
        for (const p of scene.list) {
          const anchor = anchors.get(p.id);
          if (!anchor && !p.pinned) continue;
          p.pinned = !!anchor;
          pin(p, anchor?.x ?? null, anchor?.y ?? null);
        }
      }
      props = next;
      if (props.blocked || props.linking) {
        pointTo(null);
        unpeek();
      }
      if (!drag) el.style.cursor = props.linking ? "crosshair" : hover ? "pointer" : "grab";
      invalidate();
    },
    close() {
      clearTimeout(peekTimer);
      engine.close();
      observer.disconnect();
      lastSession = {
        positions: new Map(scene.list.map((p) => [p.id, { x: p.x, y: p.y }])),
        signature: el.dataset.moving === "false" && !drag ? signature(scene, props.options) : null,
        view: motion?.to ?? view,
        width,
        height,
        fitting,
      };
      cancelAnimationFrame(raf);
      for (const [name, fn] of Object.entries(listeners)) el.removeEventListener(name, fn);
      labels.replaceChildren();
    },
  };
}
