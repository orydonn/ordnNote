import React, { useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Grid2X2, LocateFixed, Minus, Plus } from "lucide-react";
import { Button } from "../ui.jsx";
import { home, normalizeView, viewport, zoomAt } from "./PlotGeometry.js";
import { paint } from "./PlotDraw.js";

function localPoint(event, canvas) {
  const box = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - box.left) * canvas.clientWidth) / box.width,
    y: ((event.clientY - box.top) * canvas.clientHeight) / box.height,
  };
}

export function PlotCanvas({ lines, view, grid, probe, pinned, change, track }) {
  const canvas = useRef(null);
  const drag = useRef(null);
  const pending = useRef(null);
  const frame = useRef(0);
  const timer = useRef(0);
  const [preview, setPreview] = useState(null);
  const [{ width, height, dpr }, resize] = useState({ width: 1, height: 1 });
  const current = preview || view;
  const bounds = useMemo(() => viewport(current, width, height), [current, width, height]);

  useLayoutEffect(() => {
    const el = canvas.current;
    function measure() {
      if (el.clientWidth && el.clientHeight) {
        resize({ width: el.clientWidth, height: el.clientHeight, dpr: window.devicePixelRatio });
      }
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el, { box: "device-pixel-content-box" });
    measure();
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (dpr) paint(canvas.current, bounds, lines, grid);
  }, [bounds, lines, grid, dpr]);

  // Keep the high-frequency part of a gesture local. Only the final camera
  // position is sent to the workspace, even with an inertial trackpad scroll.
  function move(next) {
    pending.current = next;
    if (!frame.current) {
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        setPreview(pending.current);
      });
    }
  }

  function commit() {
    clearTimeout(timer.current);
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    setPreview(null);
    change({ view: next });
  }

  const finishWheel = useEffectEvent(() => {
    if (!drag.current) commit();
  });

  const wheel = useEffectEvent((event) => {
    event.preventDefault();
    if (drag.current || !event.deltaY) return;
    const point = localPoint(event, canvas.current);
    if (!pinned) track(bounds.mathX(point.x));
    const delta = event.deltaY * (event.deltaMode ? 16 : 1);
    const factor = Math.exp(Math.max(-1, Math.min(1, -delta * (event.ctrlKey ? 0.01 : 0.002))));
    move(zoomAt(pending.current || view, width, height, factor, point.x, point.y));
    clearTimeout(timer.current);
    timer.current = setTimeout(finishWheel, 160);
  });

  useLayoutEffect(() => {
    const el = canvas.current;
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("pointerdown", finishWheel, true);
    window.addEventListener("keydown", finishWheel, true);
    window.addEventListener("blur", finishWheel);
    return () => {
      el.removeEventListener("wheel", wheel);
      window.removeEventListener("pointerdown", finishWheel, true);
      window.removeEventListener("keydown", finishWheel, true);
      window.removeEventListener("blur", finishWheel);
      clearTimeout(timer.current);
      cancelAnimationFrame(frame.current);
    };
  }, []);

  function start(event) {
    if (event.button !== 0 || drag.current) return;
    canvas.current.setPointerCapture(event.pointerId);
    drag.current = { ...localPoint(event, canvas.current), view: current, id: event.pointerId };
  }

  function follow(event) {
    const point = localPoint(event, canvas.current);
    const origin = drag.current;
    if (!origin) {
      if (!pinned) track(bounds.mathX(point.x));
      return;
    }
    if (origin.id !== event.pointerId) return;
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    if (!pending.current && Math.hypot(dx, dy) < 3) return;
    move(
      normalizeView({
        x: origin.view.x - dx / bounds.scale,
        y: origin.view.y + dy / bounds.scale,
        zoom: origin.view.zoom,
      }),
    );
  }

  function end(event) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    if (pending.current) commit();
    else if (event.type === "pointerup") {
      const x = bounds.mathX(localPoint(event, canvas.current).x);
      track(x);
      change({ pinned: pinned ? null : x });
    }
  }

  function keys(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || drag.current) return;
    const step = (event.shiftKey ? 150 : 45) / bounds.scale;
    const moves = { ArrowUp: [0, step], ArrowDown: [0, -step], ArrowLeft: [-step, 0], ArrowRight: [step, 0] };
    if (moves[event.key]) {
      const [dx, dy] = moves[event.key];
      change({ view: normalizeView({ ...view, x: view.x + dx, y: view.y + dy }) });
    } else if (["+", "=", "-"].includes(event.key)) {
      change({ view: zoomAt(view, width, height, event.key === "-" ? 0.8 : 1.25) });
    } else if (event.key === "0" || event.key === "Home") change({ view: home });
    else if (event.key === "Escape" && pinned) change({ pinned: null });
    else return;
    event.preventDefault();
  }

  const px = bounds.screenX(probe);
  return (
    <div className="plot-stage">
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="График функций. Стрелки перемещают график, плюс и минус меняют масштаб, ноль возвращает исходный вид."
        onPointerDown={start}
        onPointerMove={follow}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onKeyDown={keys}
      />
      {px >= 0 && px <= width && lines.some((line) => line.visible && line.fn) && (
        <div className="plot-guide" style={{ left: px }} aria-hidden="true">
          {lines.map(({ id, color, visible, fn }) => {
            if (!visible || !fn) return null;
            const y = bounds.screenY(fn(probe));
            if (y >= 0 && y <= height) return <i key={id} style={{ top: y, background: color }} />;
          })}
        </div>
      )}
      <div className="plot-tools">
        <Button
          icon={Plus}
          name="Приблизить"
          run={() => change({ view: zoomAt(view, width, height, 1.25) })}
        />
        <Button icon={Minus} name="Отдалить" run={() => change({ view: zoomAt(view, width, height, 0.8) })} />
        <Button icon={LocateFixed} name="Сбросить вид" run={() => change({ view: home })} />
        <Button
          icon={Grid2X2}
          size={16}
          name={grid ? "Скрыть сетку" : "Показать сетку"}
          aria-pressed={grid}
          run={() => change({ grid: !grid })}
        />
      </div>
    </div>
  );
}
