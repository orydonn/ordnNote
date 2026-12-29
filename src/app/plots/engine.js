const functions = new Map(
  Object.entries({
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    asin: Math.asin,
    acos: Math.acos,
    atan: Math.atan,
    sqrt: Math.sqrt,
    abs: Math.abs,
    exp: Math.exp,
    ln: Math.log,
    log: Math.log,
    log10: Math.log10,
  }),
);

const operators = new Map([
  ["+", [1, (a, b) => a + b]],
  ["-", [1, (a, b) => a - b]],
  ["*", [2, (a, b) => a * b]],
  ["/", [2, (a, b) => a / b]],
  ["^", [3, Math.pow]],
]);

// Keep constants as numbers so only the parts that depend on x run per point.
function unary(op, a) {
  return typeof a === "number" ? op(a) : (x) => op(a(x));
}

function binary(op, a, b) {
  if (typeof a === "number") return typeof b === "number" ? op(a, b) : (x) => op(a, b(x));
  return typeof b === "number" ? (x) => op(a(x), b) : (x) => op(a(x), b(x));
}

export function compile(source) {
  if (typeof source !== "string") throw new Error("Введите формулу");
  if (source.length > 1024) throw new Error("Формула слишком длинная");

  const formula = source
    .toLowerCase()
    .replace(/\\(?:left|right)(?=\s*[()])/g, "")
    .replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=/, "")
    .replace(/\\(?:times|cdot)(?![a-z])|[×·⋅]/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-");
  // The final alternative keeps every unknown symbol for the parser to reject.
  const tokens = formula.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|\\?[a-z]+\d*|\S/gu);
  if (!tokens) throw new Error("Введите формулу");
  if (tokens.length > 256) throw new Error("Слишком много операций в формуле");
  let pos = 0;

  function group(open, depth) {
    if (open !== "(" && open !== "{") throw new Error("Нужен аргумент в скобках");
    const close = open === "(" ? ")" : "}";
    const result = expression(1, depth + 1);
    if (tokens[pos++] !== close) throw new Error("Не хватает скобки «" + close + "»");
    return result;
  }

  function primary(token, depth) {
    if (!token || token === ")" || token === "}") throw new Error("Ожидается число, x или функция");
    if (token === "(" || token === "{") return group(token, depth);
    if (token === "+" || token === "-") {
      // Signs bind below powers, so -x^2 = -(x^2) and 2^-x is valid.
      const operand = expression(3, depth + 1);
      return token === "-" ? unary((a) => -a, operand) : operand;
    }
    if (token === "x") return (x) => x;
    if (token === "e") return Math.E;
    if (token === "pi" || token === "π" || token === "\\pi") return Math.PI;
    if (token === "\\frac") {
      const numerator = group(tokens[pos++], depth);
      const denominator = group(tokens[pos++], depth);
      return binary(operators.get("/")[1], numerator, denominator);
    }
    const fn = functions.get(token.replace(/^\\/, ""));
    if (fn) return unary(fn, group(tokens[pos++], depth));
    if (/^[\d.]/.test(token) && token !== ".") {
      const value = Number(token);
      if (!Number.isFinite(value)) throw new Error("Слишком большое число");
      return value;
    }
    throw new Error("Неизвестный символ или имя «" + token.slice(0, 20) + "»");
  }

  function expression(min, depth) {
    if (depth > 32) throw new Error("Слишком глубокая вложенность формулы");
    let left = primary(tokens[pos++], depth);
    while (pos < tokens.length) {
      const next = tokens[pos];
      if (next === ")" || next === "}") break;
      const explicit = operators.get(next);
      const [priority, op] = explicit || operators.get("*");
      if (priority < min) break;
      if (explicit) pos++;
      else if (/^[\d.]/.test(next) && /^[\d.]/.test(tokens[pos - 1])) {
        throw new Error("Между числами нужен знак операции");
      }
      const right = expression(next === "^" ? priority : priority + 1, depth + 1);
      left = binary(op, left, right);
    }
    return left;
  }

  const result = expression(1, 0);
  if (pos !== tokens.length) throw new Error("Лишняя скобка «" + tokens[pos] + "»");
  return typeof result === "number" ? () => result : result;
}

// Clip the end of a short chord before a very large y reaches the canvas.
function endpoint(x, y, otherX, otherY, yMin, yMax) {
  if (y >= yMin && y <= yMax) return [x, y];
  const edge = y < yMin ? yMin : yMax;
  return [x + (otherX - x) * ((edge - y) / (otherY - y)), edge];
}

export function sample(fn, { xMin, xMax, yMin, yMax, width, height }) {
  const dx = xMax - xMin;
  const dy = yMax - yMin;
  if (
    ![xMin, xMax, yMin, yMax, dx, dy, width, height].every(Number.isFinite) ||
    dx <= 0 ||
    dy <= 0 ||
    width <= 0 ||
    height <= 0
  )
    return [];

  const steps = Math.min(4096, Math.max(32, Math.ceil(width)));
  const pixel = dy / height;
  const segments = [];
  let path = null;
  let splits;

  function connect(x0, y0, x1, y1) {
    const low = Math.min(y0, y1);
    const high = Math.max(y0, y1);
    const valid0 = Number.isFinite(y0);
    const valid1 = Number.isFinite(y1);
    if ((high <= yMin && low < yMin) || (low >= yMax && high > yMax) || (!valid0 && !valid1)) {
      path = null;
      return;
    }

    // At a pole the midpoint typically lies outside the endpoint range.
    // A steep straight line still fits its chord.
    if (!valid0 || !valid1 || (low < 0 && high > 0) || high - low > 2 * pixel) {
      const x = x0 + (x1 - x0) / 2;
      const y = fn(x);
      const gap = !valid0 || !valid1 || !Number.isFinite(y);
      const pole = y < low || y > high;
      if (gap || pole || Math.abs(y - (y0 / 2 + y1 / 2)) > pixel / 2) {
        if (splits > 0 && x > x0 && x < x1) {
          splits--;
          connect(x0, y0, x, y);
          connect(x, y, x1, y1);
          return;
        }
        if (gap || pole) {
          path = null;
          return;
        }
      }
    }

    if (!path) {
      path = [endpoint(x0, y0, x1, y1, yMin, yMax)];
      segments.push(path);
    }
    path.push(endpoint(x1, y1, x0, y0, yMin, yMax));
    if (y1 < yMin || y1 > yMax) path = null;
  }

  let x = xMin;
  let y = fn(x);
  for (let i = 1; i <= steps; i++) {
    const nextX = i === steps ? xMax : xMin + dx * (i / steps);
    if (nextX <= x) continue;
    const nextY = fn(nextX);
    // Both halves share the budget, even for arbitrarily fast oscillations.
    splits = 5;
    connect(x, y, nextX, nextY);
    x = nextX;
    y = nextY;
  }
  return segments;
}
