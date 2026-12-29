import { test } from "node:test";
import assert from "node:assert/strict";
import { compile, sample } from "../src/app/plots/engine.js";

const view = { xMin: -10, xMax: 10, yMin: -5, yMax: 5, width: 800, height: 400 };

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-10, actual + " ≠ " + expected);
}

test("compile reusable functions with implicit multiplication and standard precedence", () => {
  const f = compile(" f ( x ) = -x^2 + 2x - .5 ");
  near(f(-2), -8.5);
  near(f(3), -3.5);
  near(compile("y = 2sin(x) + π(x + 1)")(Math.PI / 2), 2 + Math.PI * (Math.PI / 2 + 1));
  near(compile("(x+1)(x-1) + 2.5e-2x")(4), 15.1);
  near(compile("2^3^2")(0), 512);
  near(compile("2^-x^2")(2), 1 / 16);
  near(compile("(-x)^2 - +x")(-2), 6);
  near(compile("8/4/2 - 3 - 1")(0), -3);
  near(compile("2 × x − 6 ÷ 3 + 2·x")(3), 10);
});

test("support the named functions in radians and mathematical constants", () => {
  for (const name of ["sin", "cos", "tan", "asin", "acos", "atan", "sqrt", "abs", "exp", "log", "log10"]) {
    near(compile(name + "(x)")(0.42), Math[name](0.42));
  }
  near(compile("ln(e) + cos(pi) + log10(100)")(0), 2);
  near(compile("2e^x")(2), 2 * Math.E ** 2);
  assert.ok(Number.isNaN(compile("sqrt(-x)")(1)));
  assert.equal(compile("1/x")(0), Infinity);
});

test("read nested LaTeX fractions, groups, powers and functions", () => {
  near(compile("y = \\frac{1}{x}")(4), 0.25);
  near(compile("\\sin\\left(\\frac{\\pi}{2}\\right) + \\sqrt{x^{2}}")(-3), 4);
  near(compile("2\\cdot\\frac{x+1}{\\frac{3}{2}} + x^{-2}")(2), 4.25);
});

test("reject malformed expressions and JavaScript with concise Russian errors", () => {
  for (const source of [
    null,
    "",
    "y = ",
    "()",
    "x+",
    "*x",
    "x^^2",
    "1.2.3",
    "2 4",
    "1e999",
    "sin",
    "sqrt()",
    "x)",
    "(x",
    "x^{2)",
    "\\frac{x}",
    "a = x",
    "x=0",
    "y==x",
    "x,0",
    "x % 2",
    "sin(0,1)",
    "__proto__",
    "constructor(x)",
    "toString()",
    "Math.sin(x)",
    "globalThis.process",
    "x['a']",
    "(x)=>x",
    "x;alert(1)",
    "new Function('return 1')()",
    "\\unknown{x}",
    "x/* comment */",
  ]) {
    assert.throws(
      () => compile(source),
      (e) => e instanceof Error && /[а-яё]/i.test(e.message) && e.message.length < 90,
      String(source),
    );
  }
});

test("bound source, token count and recursion through signs, groups and powers", () => {
  assert.throws(() => compile("1".repeat(1025)), /длинная/);
  assert.throws(() => compile("x+".repeat(128) + "x"), /операций/);
  for (const source of ["-".repeat(40) + "x", "(".repeat(40) + "x" + ")".repeat(40), "x^".repeat(40) + "2"]) {
    assert.throws(() => compile(source), /вложенность/);
  }
});

test("return ordered mathematical coordinates clipped to the viewport", () => {
  const segments = sample(compile("2x"), view);
  assert.equal(segments.length, 1);
  const [line] = segments;
  assert.deepEqual(line[0], [-2.5, -5]);
  assert.deepEqual(line.at(-1), [2.5, 5]);
  for (const [i, [x, y]] of line.entries()) {
    if (i) assert.ok(x > line[i - 1][0]);
    near(y, 2 * x);
  }
  const [flat] = sample(compile("5"), view);
  assert.deepEqual(flat[0], [-10, 5]);
  assert.deepEqual(flat.at(-1), [10, 5]);
  assert.deepEqual(sample(compile("6"), view), []);
});

test("split at poles on and between sample columns, even at very large y scales", () => {
  for (const [formula, poles] of [
    ["1/x", [0]],
    ["1/(x-.012)", [0.012]],
    ["tan(x)", [-5, -3, -1, 1, 3, 5].map((n) => (n * Math.PI) / 2)],
  ]) {
    for (const width of [800, 801]) {
      for (const limit of [5, 1e10]) {
        const segments = sample(compile(formula), { ...view, width, yMin: -limit, yMax: limit });
        assert.equal(segments.length, poles.length + 1, formula);
        for (const [i, pole] of poles.entries()) {
          assert.ok(segments[i].at(-1)[0] < pole, formula);
          assert.ok(segments[i + 1][0][0] > pole, formula);
        }
      }
    }
  }
});

test("keep a steep continuous line crossing the entire plot in one column", () => {
  const paths = sample(compile("10000(x-.012)"), view);
  assert.equal(paths.length, 1);
  near(paths[0][0][0], 0.0115);
  near(paths[0].at(-1)[0], 0.0125);
});

test("do not draw a vertical stroke at a pole when both branches are positive on screen", () => {
  const shifted = { ...view, xMin: -1000, xMax: 1000, yMin: 990, yMax: 1010 };
  const paths = sample(compile("1000+1/(x-.01)"), shifted);
  assert.equal(paths.length, 2);
  assert.ok(paths[0].at(-1)[0] < 0.01);
  assert.ok(paths[1][0][0] > 0.01);
});

test("omit non-finite values and separate disconnected domains", () => {
  const paths = sample(compile("sqrt(x^2-1)"), view);
  assert.equal(paths.length, 2);
  near(paths[0].at(-1)[0], -1);
  near(paths[1][0][0], 1);
  for (const point of paths.flat()) assert.ok(point.every(Number.isFinite));
  assert.deepEqual(sample(compile("sqrt(-1)"), view), []);
  assert.deepEqual(sample(compile("1/0"), view), []);
});

test("skip invalid viewports and cap work on oversized canvases", () => {
  let calls = 0;
  const flat = () => {
    calls++;
    return 1;
  };
  for (const invalid of [{ width: 0 }, { height: NaN }, { xMin: 10 }, { yMax: -10 }, { xMax: Infinity }]) {
    assert.deepEqual(sample(flat, { ...view, ...invalid }), []);
  }
  assert.equal(calls, 0);
  sample(flat, { ...view, width: 1e9 });
  assert.ok(calls <= 4097);
});

test("cap adaptive work for frequencies above the canvas resolution", () => {
  let calls = 0;
  sample((x) => {
    calls++;
    return Math.sin(1e6 * x);
  }, view);
  assert.ok(calls <= 12 * view.width + 1);
});
