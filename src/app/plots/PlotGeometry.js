export const home = { x: 0, y: 0, zoom: 1 };

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const center = (n) => (Number.isFinite(n) ? clamp(n, -1e8, 1e8) : 0);

export function normalizeView(view) {
  return {
    x: center(view?.x),
    y: center(view?.y),
    zoom: Number.isFinite(view?.zoom) ? clamp(view.zoom, 0.0001, 10000) : 1,
  };
}

// A unit is the same length along both axes, including after resizing the pane.
export function viewport(view, width, height) {
  const scale = Math.min(width / 14, height / 8.5) * view.zoom;
  const dx = width / (2 * scale);
  const dy = height / (2 * scale);
  return {
    width,
    height,
    scale,
    xMin: view.x - dx,
    xMax: view.x + dx,
    yMin: view.y - dy,
    yMax: view.y + dy,
    screenX: (x) => (x - view.x) * scale + width / 2,
    screenY: (y) => (view.y - y) * scale + height / 2,
    mathX: (x) => (x - width / 2) / scale + view.x,
    mathY: (y) => (height / 2 - y) / scale + view.y,
  };
}

export function zoomAt(view, width, height, factor, x = width / 2, y = height / 2) {
  const next = normalizeView({ ...view, zoom: view.zoom * factor });
  const a = viewport(view, width, height);
  const b = viewport(next, width, height);
  return normalizeView({
    zoom: next.zoom,
    x: view.x + (a.mathX(x) - b.mathX(x)),
    y: view.y + (a.mathY(y) - b.mathY(y)),
  });
}

export function gridStep(scale) {
  const span = 43 / scale;
  const unit = 10 ** Math.floor(Math.log10(span));
  return [1, 2, 5, 10].find((multiplier) => multiplier * unit >= span) * unit;
}

export function numberText(value) {
  if (!Number.isFinite(value)) return "—";
  if (value === 0) return "0";
  if (Math.abs(value) < 0.0001 || Math.abs(value) >= 1e8)
    return value.toExponential(4).replace(/\.?0+e/, "e");
  const decimals = Math.max(5, 4 - Math.floor(Math.log10(Math.abs(value))));
  return String(+value.toFixed(decimals));
}
