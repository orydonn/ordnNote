import {
  clearSnippet,
  nextSnippetField,
  prevSnippetField,
  snippetCompletion,
  snippetKeymap,
  startCompletion,
} from "@codemirror/autocomplete";
import { isolateHistory } from "@codemirror/commands";
import { syntaxTree } from "@codemirror/language";
import { EditorSelection } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import { mathPreview } from "./preview.js";
import { inCode, inMath, isCode, isMath } from "./syntax.js";

export { mathMarkdown } from "./syntax.js";

function insert(view, block) {
  const { state } = view;
  if (state.readOnly || state.selection.ranges.length !== 1) return false;
  const { from, to } = state.selection.main;
  if (inCode(state, from)) return false;
  let protectedRange = false;
  syntaxTree(state).iterate({
    from,
    to,
    enter(node) {
      if (node.from < to && node.to > from && (isCode(node.name) || isMath(node.name))) protectedRange = true;
      if (protectedRange) return false;
    },
  });
  if (protectedRange) return false;
  const selected = state.sliceDoc(from, to);
  const text = selected.trim();
  const start = from + selected.indexOf(text);
  const end = start + text.length;
  const display = block || text.includes("\n");
  const prefix = display ? (start === state.doc.lineAt(start).from ? "$$\n" : "\n$$\n") : "$";
  const suffix = display ? (end === state.doc.lineAt(end).to ? "\n$$" : "\n$$\n") : "$";
  const body = start + prefix.length;
  view.dispatch(
    state.update({
      changes: { from: start, to: end, insert: prefix + text + suffix },
      selection: EditorSelection.range(body, body + text.length),
      annotations: isolateHistory.of("full"),
      userEvent: "input.format",
      scrollIntoView: true,
    }),
  );
  return true;
}

export const insertInlineMath = (view) => insert(view, false);
export const insertBlockMath = (view) => insert(view, true);

const template = (label, detail, body, boost = 0) =>
  snippetCompletion(body + "#{0}", { label, detail, boost, type: "function" });

const power = template("^{}", "Степень", "^{#{1:2}}");
const index = template("_{}", "Нижний индекс", "_{#{1:i}}");
const options = [
  template("\\frac", "Дробь", "\\frac{#{1:a}}{#{2:b}}", 9),
  template("\\sqrt", "Квадратный корень", "\\sqrt{#{1:x}}", 8),
  template("\\int", "∫  Интеграл", "\\int_{#{1:a}}^{#{2:b}} #{3:f(x)}\\,d#{4:x}", 7),
  template("\\sum", "∑  Сумма", "\\sum_{#{1:i=1}}^{#{2:n}} #{3:a_i}", 6),
  template("\\pow", "Степень", "#{1:x}^{#{2:2}}", 5),
  template("\\prod", "∏  Произведение", "\\prod_{#{1:i=1}}^{#{2:n}} #{3:a_i}"),
  template("\\lim", "Предел", "\\lim_{#{1:x} \\to #{2:0}} #{3:f(x)}"),
  template("\\root", "Корень n-й степени", "\\sqrt[#{1:n}]{#{2:x}}"),
  template("\\log", "Логарифм", "\\log_{#{1:2}} #{2:x}"),
  template("\\vec", "Вектор", "\\vec{#{1:v}}"),
  template("\\binom", "Биномиальный коэффициент", "\\binom{#{1:n}}{#{2:k}}"),
  template("\\matrix", "Матрица 2 × 2", "\\begin{pmatrix}#{1:a} & #{2:b} \\\\ #{3:c} & #{4:d}\\end{pmatrix}"),
  ...["sin", "cos", "tan", "ln", "exp"].map((fn) => template("\\" + fn, fn + "(x)", "\\" + fn + "(#{1:x})")),
  ...Object.entries({
    alpha: "α",
    beta: "β",
    gamma: "γ",
    delta: "δ",
    epsilon: "ϵ",
    varepsilon: "ε",
    zeta: "ζ",
    eta: "η",
    theta: "θ",
    iota: "ι",
    kappa: "κ",
    lambda: "λ",
    mu: "μ",
    nu: "ν",
    xi: "ξ",
    pi: "π",
    rho: "ρ",
    sigma: "σ",
    tau: "τ",
    upsilon: "υ",
    phi: "ϕ",
    varphi: "φ",
    chi: "χ",
    psi: "ψ",
    omega: "ω",
    Gamma: "Γ",
    Delta: "Δ",
    Theta: "Θ",
    Lambda: "Λ",
    Xi: "Ξ",
    Pi: "Π",
    Sigma: "Σ",
    Upsilon: "Υ",
    Phi: "Φ",
    Psi: "Ψ",
    Omega: "Ω",
    infty: "∞",
    pm: "±",
    times: "×",
    cdot: "⋅",
    approx: "≈",
    neq: "≠",
    leq: "≤",
    geq: "≥",
    to: "→",
    Rightarrow: "⇒",
    partial: "∂",
    nabla: "∇",
  }).map(([name, detail]) => ({ label: "\\" + name, detail, type: "constant" })),
];

export function mathSource(context) {
  const { state, pos } = context;
  if (state.readOnly || !state.selection.main.empty || state.selection.ranges.length !== 1) return null;
  const token = context.matchBefore(/\\+[a-zA-Z]*|\\*[_^]/);
  if ((!token && !context.explicit) || !inMath(state, pos)) return null;
  if (!token) return { from: pos, options };
  const last = token.text.at(-1);
  if (last === "^" || last === "_") {
    if (token.text.length % 2 === 0) return null;
    return { from: pos - 1, options: [last === "^" ? power : index] };
  }
  const slashes = token.text.match(/^\\+/)[0].length;
  if (slashes % 2 === 0) return null;
  return { from: token.from + slashes - 1, options, validFor: /^\\[a-zA-Z]*$/ };
}

// The built-in snippet keymap has highest priority. Let wikiLinks handle
// an open completion menu first, then navigate fields, then indent.
export const mathExtension = [
  mathPreview,
  snippetKeymap.of([]),
  keymap.of([
    { key: "Mod-Shift-m", run: insertInlineMath },
    { key: "Mod-Alt-m", run: insertBlockMath },
    {
      key: "Ctrl-Space",
      run: (view) => inMath(view.state, view.state.selection.main.head) && startCompletion(view),
    },
    { key: "Tab", run: nextSnippetField, shift: prevSnippetField },
    { key: "Escape", run: clearSnippet },
  ]),
];
