import { sample } from "./engine.js";
import { gridStep } from "./PlotGeometry.js";

const paper = "#141e2b";

function drawAxes(ctx, bounds, grid, ratio) {
  const { width, height, scale, xMin, xMax, yMin, yMax, screenX, screenY } = bounds;
  const step = gridStep(scale);
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  const axisX = screenX(0);
  const axisY = screenY(0);
  const hasX = axisY >= 0 && axisY <= height;
  const hasY = axisX >= 0 && axisX <= width;
  const label = (n) => n.toFixed(decimals).replace("-", "−");
  const line = (x1, y1, x2, y2) => {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  };
  const stroke = (color, weight) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.stroke();
    ctx.beginPath();
  };
  const snap = (n) => (Math.floor(n * ratio) + 0.5) / ratio;

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  ctx.beginPath();
  if (grid) {
    // The finer grid uses single device pixels on Retina displays.
    for (const divisions of [4, 1]) {
      const interval = step / divisions;
      for (let i = Math.ceil(xMin / interval); i <= Math.floor(xMax / interval); i++) {
        const x = snap(screenX(i * interval));
        line(x, 0, x, height);
      }
      for (let i = Math.ceil(yMin / interval); i <= Math.floor(yMax / interval); i++) {
        const y = snap(screenY(i * interval));
        line(0, y, width, y);
      }
      if (divisions === 1) stroke("#2c3d50", 1);
      else stroke("#203042", 1 / ratio);
    }
  }

  if (hasX) {
    line(0, axisY, width - 8, axisY);
    line(width - 14, axisY - 3, width - 8, axisY);
    line(width - 14, axisY + 3, width - 8, axisY);
  }
  if (hasY) {
    line(axisX, height, axisX, 8);
    line(axisX - 3, 14, axisX, 8);
    line(axisX + 3, 14, axisX, 8);
  }
  stroke("#7d93ad", 1.15);

  const text = (value, x, y) => {
    ctx.strokeText(value, x, y);
    ctx.fillText(value, x, y);
  };
  ctx.font = "450 11.5px Inter, system-ui";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#9cacc1";
  ctx.strokeStyle = paper;
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";

  // If the origin is off screen the tick labels stay at the closest edge.
  const xmax = Math.max(ctx.measureText(label(xMin)).width, ctx.measureText(label(xMax)).width);
  const ymax = Math.max(ctx.measureText(label(yMin)).width, ctx.measureText(label(yMax)).width);
  const stride = Math.ceil((xmax + 14) / (step * scale));
  const top = axisY > height - 23;
  const left = axisX < ymax + 13;
  const labelY = top ? Math.min(height - 12, axisY - 15) : Math.max(12, axisY + 15);
  const labelX = left ? Math.max(7, axisX + 9) : Math.min(width - 7, axisX - 9);
  ctx.textAlign = "center";
  for (let i = Math.ceil(xMin / step); i <= Math.floor(xMax / step); i++) {
    const x = screenX(i * step);
    if (hasX) line(x, axisY - 3, x, axisY + 3);
    if (i === 0 || i % stride !== 0 || x < xmax / 2 + 3 || x > width - xmax / 2 - 4) continue;
    if (Math.abs(x - labelX) > xmax / 2 + ymax) text(label(i * step), x, labelY);
  }
  ctx.textAlign = left ? "left" : "right";
  for (let i = Math.ceil(yMin / step); i <= Math.floor(yMax / step); i++) {
    const y = screenY(i * step);
    if (hasY) line(axisX - 3, y, axisX + 3, y);
    if (i !== 0 && y > 10 && y < height - 9 && Math.abs(y - labelY) > 15) text(label(i * step), labelX, y);
  }
  if (hasX && hasY) text("0", labelX, labelY);
  stroke("#7d93ad", 1);
  ctx.font = "italic 16px Georgia, serif";
  ctx.fillStyle = "#bacbe1";
  ctx.strokeStyle = paper;
  ctx.lineWidth = 3;
  ctx.textAlign = "center";
  if (hasX) text("x", width - 14, axisY < 24 ? axisY + 14 : axisY - 14);
  if (hasY) text("y", axisX > width - 24 ? axisX - 14 : axisX + 14, 15);
}

export function paint(canvas, bounds, lines, grid) {
  const { width, height, screenX, screenY } = bounds;
  const ratio = window.devicePixelRatio || 1;
  const w = Math.round(width * ratio);
  const h = Math.round(height * ratio);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
  drawAxes(ctx, bounds, grid, ratio);
  ctx.lineJoin = ctx.lineCap = "round";
  for (const { fn, color, visible } of lines) {
    if (!fn || !visible) continue;
    ctx.beginPath();
    for (const segment of sample(fn, bounds)) {
      for (let i = 0; i < segment.length; i++) {
        const [x, y] = segment[i];
        if (i === 0) ctx.moveTo(screenX(x), screenY(y));
        else ctx.lineTo(screenX(x), screenY(y));
      }
    }
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = "#0e192775";
    ctx.stroke();
    ctx.lineWidth = 2.45;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
}
