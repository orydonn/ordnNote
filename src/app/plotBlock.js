import { StateField, StateEffect } from "@codemirror/state";
import { EditorView, WidgetType, Decoration } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { compile } from "./plots/engine.js";
import { paint } from "./plots/PlotDraw.js";
import { home, viewport } from "./plots/PlotGeometry.js";
import { sourceMode } from "./live.js";

export function plotMarkdown(expressions) {
  return ["```plot", ...expressions.map((s) => s.replace(/[\r\n]/g, " ").trim()), "```"].join("\n");
}

const palette = ["#8dbeff", "#f1b18e", "#84d5a5", "#beafff", "#eb9db6", "#ead791"];
function draw(canvas, curves, width) {
  if (width < 32) return;
  const lines = curves.map((fn, i) => ({ fn, color: palette[i % palette.length], visible: true }));
  paint(canvas, viewport(home, width, 220), lines, true);
}

class Plot extends WidgetType {
  constructor(from, to, lines, open) {
    super();
    this.from = from;
    this.to = to;
    this.lines = lines;
    this.open = open;
  }
  eq(other) {
    return (
      this.from === other.from && this.to === other.to && this.lines.join("\n") === other.lines.join("\n")
    );
  }
  get estimatedHeight() {
    return 270;
  }
  toDOM(view) {
    const box = document.createElement("figure");
    box.className = "md-plot";
    const caption = document.createElement("figcaption");
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-label", "График " + this.lines.join(", "));
    canvas.setAttribute("role", "img");
    const legend = document.createElement("div");
    legend.className = "md-plot-legend";
    const curves = this.lines.map((s, i) => {
      const part = document.createElement("span");
      legend.appendChild(part);
      part.textContent = s;
      part.title = s;
      part.style.color = palette[i % palette.length];
      try {
        return compile(s);
      } catch (e) {
        part.textContent = s + " · " + e.message;
        part.title = e.message;
        part.style.color = "#ffab98";
        return null;
      }
    });
    const button = (label, action) => {
      const item = document.createElement("button");
      item.type = "button";
      item.textContent = label;
      item.onmousedown = (e) => e.preventDefault();
      item.onclick = action;
      return item;
    };
    const edit = () => {
      view.dispatch({ selection: { anchor: view.state.doc.lineAt(this.from).to + 1 }, scrollIntoView: true });
      view.focus();
    };
    caption.append(
      legend,
      button("Код", edit),
      button("В графики ↗", () =>
        this.open(this.lines, { from: this.from, to: this.to, raw: view.state.sliceDoc(this.from, this.to) }),
      ),
    );
    canvas.onclick = edit;
    canvas.title = "Редактировать выражения";
    box.append(canvas, caption);
    this.observer = new ResizeObserver(([entry]) => draw(canvas, curves, entry.contentRect.width));
    this.observer.observe(canvas);
    return box;
  }
  destroy() {
    this.observer?.disconnect();
  }
}

const focus = StateEffect.define();
export function plotExtension(open) {
  function blocksIn(state) {
    const items = [];
    const doc = state.doc;
    syntaxTree(state).iterate({
      enter(ref) {
        if (ref.name === "Document") return;
        if (ref.name !== "FencedCode") return false;
        const { from, to } = ref;
        if (
          !/^\s*```plot\s*$/.test(doc.lineAt(from).text) ||
          ref.node.lastChild?.name !== "CodeMark" ||
          to - from > 13000
        )
          return false;
        const lines = state
          .sliceDoc(from, to)
          .split("\n")
          .slice(1, -1)
          .map((s) => s.trim())
          .filter(Boolean);
        if (lines.length && lines.length <= 12) items.push({ from, to, lines });
        return false;
      },
    });
    return items;
  }
  function build(state, focused, items = blocksIn(state)) {
    const decorations = [];
    if (!state.facet(sourceMode))
      for (const { from, to, lines } of items) {
        if (focused && state.selection.ranges.some((s) => s.to >= from && s.from <= to)) continue;
        decorations.push(
          Decoration.replace({ block: true, widget: new Plot(from, to, lines, open) }).range(from, to),
        );
      }
    return { tree: syntaxTree(state), items, focused, decorations: Decoration.set(decorations) };
  }
  return [
    EditorView.focusChangeEffect.of((_, hasFocus) => focus.of(hasFocus)),
    StateField.define({
      create: (state) => build(state, false),
      update(prev, tr) {
        const focused = tr.effects.find((e) => e.is(focus))?.value ?? prev.focused;
        if (tr.docChanged || syntaxTree(tr.state) !== prev.tree) return build(tr.state, focused);
        if (focused === prev.focused && !tr.reconfigured && (!tr.selection || !prev.items.length))
          return prev;
        return build(tr.state, focused, prev.items);
      },
      provide: (field) => EditorView.decorations.from(field, (v) => v.decorations),
    }),
  ];
}
