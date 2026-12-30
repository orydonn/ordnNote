import { WidgetType } from "@codemirror/view";
import { compile } from "./plots/engine.js";
import { paint } from "./plots/PlotDraw.js";
import { home, viewport } from "./plots/PlotGeometry.js";

export function plotMarkdown(expressions) {
  return ["```plot", ...expressions.map((s) => s.replace(/[\r\n]/g, " ").trim()), "```"].join("\n");
}

const palette = ["#8dbeff", "#f1b18e", "#84d5a5", "#beafff", "#eb9db6", "#ead791"];
function draw(canvas, curves, width) {
  if (width < 32) return;
  const lines = curves.map((fn, i) => ({ fn, color: palette[i % palette.length], visible: true }));
  paint(canvas, viewport(home, width, 220), lines, true);
}

export class Plot extends WidgetType {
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
