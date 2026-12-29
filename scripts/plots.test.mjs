import test from "node:test";
import assert from "node:assert/strict";
import {
  gridStep,
  home,
  normalizeView,
  numberText,
  viewport,
  zoomAt,
} from "../src/app/plots/PlotGeometry.js";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} ≠ ${b}`);

test("plot coordinates round-trip and axes have the same unit length", () => {
  for (const [width, height] of [
    [900, 558],
    [495, 326],
    [600, 220],
  ]) {
    const v = viewport({ x: -1.5, y: 7, zoom: 2 }, width, height);
    near(v.screenX(v.xMin), 0);
    near(v.screenX(v.xMax), width);
    near(v.screenY(v.yMax), 0);
    near(v.screenY(v.yMin), height);
    near(v.mathX(v.screenX(2.5)), 2.5);
    near(v.mathY(v.screenY(-9)), -9);
    near(v.screenX(1) - v.screenX(0), v.screenY(0) - v.screenY(1));
  }
});

test("zoom keeps the math point under the pointer, including at the scale limits", () => {
  let view = { x: 7, y: -3, zoom: 1.4 };
  const initial = viewport(view, 850, 525);
  const x = 81;
  const y = 333;
  for (const factor of [2, 0.75, 1e-20, 1e20, 1.3, 0.5]) {
    view = zoomAt(view, 850, 525, factor, x, y);
    const v = viewport(view, 850, 525);
    near(v.mathX(x), initial.mathX(x));
    near(v.mathY(y), initial.mathY(y));
    assert.ok(v.scale > 0 && Number.isFinite(v.scale));
    assert.ok(gridStep(v.scale) * v.scale >= 42.999);
    assert.ok(gridStep(v.scale) * v.scale <= 108);
  }
  assert.deepEqual(zoomAt(home, 495, 326, 1.25), { ...home, zoom: 1.25 });
});

test("invalid saved cameras and undefined function values stay displayable", () => {
  assert.deepEqual(normalizeView({ x: null, y: Infinity, zoom: "12" }), home);
  assert.deepEqual(normalizeView(), home);
  assert.ok(normalizeView({ zoom: 0 }).zoom > 0);
  for (const v of [null, undefined, NaN, Infinity, -Infinity]) assert.equal(numberText(v), "—");
  assert.equal(numberText(-0), "0");
  assert.equal(numberText(1e-8), "1e-8");
  assert.equal(numberText(-4.2), "-4.2");
});
