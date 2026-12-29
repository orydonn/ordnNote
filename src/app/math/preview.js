import { syntaxTree } from "@codemirror/language";
import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType } from "@codemirror/view";
import katex from "katex";
import { sourceMode } from "../live.js";
import { isMath, maxLength } from "./syntax.js";

// Cache only KaTeX output, never live DOM or editor states. Keep a second
// bound by size since a single matrix can dwarf hundreds of short formulas.
const cache = new Map();
let cacheSize = 0;
export function renderMath(tex, displayMode) {
  if (!tex || tex.length > maxLength) return null;
  const key = (displayMode ? "D" : "I") + tex;
  if (cache.has(key)) {
    const value = cache.get(key);
    cache.delete(key);
    cache.set(key, value);
    return value;
  }
  let html = null;
  try {
    html = katex.renderToString(tex, {
      displayMode,
      trust: false,
      throwOnError: true,
      strict: "ignore",
      maxSize: 12,
      maxExpand: 256,
    });
    if (html.length > 256000) html = null;
  } catch {
    // Invalid LaTeX remains visible and editable, as plain text.
  }
  cache.set(key, html);
  cacheSize += key.length + (html?.length ?? 0);
  while (cache.size > 160 || cacheSize > 1500000) {
    const oldest = cache.keys().next().value;
    cacheSize -= oldest.length + (cache.get(oldest)?.length ?? 0);
    cache.delete(oldest);
  }
  return html;
}

class Formula extends WidgetType {
  constructor(raw, display, block) {
    super();
    this.raw = raw;
    this.display = display;
    this.block = block;
  }
  eq(other) {
    return this.raw === other.raw && this.display === other.display && this.block === other.block;
  }
  get estimatedHeight() {
    return this.block ? 62 : -1;
  }
  toDOM(view) {
    const dom = document.createElement("span");
    dom.className = "md-math " + (this.block ? "md-math-block" : "md-math-inline");
    const width = this.display ? 2 : 1;
    const body = this.raw.slice(width, -width).trimEnd();
    const html = renderMath(body.trimStart(), this.display);
    if (html) {
      dom.innerHTML = html;
      dom.title = "Нажмите, чтобы изменить формулу";
    } else {
      dom.textContent = this.raw;
      dom.classList.add("md-math-error");
      dom.title = "Не удалось показать формулу. Нажмите, чтобы проверить LaTeX";
    }
    dom.onmousedown = (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      // The widget may have moved as a result of unrelated edits above it.
      const anchor = view.posAtDOM(dom) + width + body.length;
      view.focus();
      view.dispatch({ selection: { anchor }, scrollIntoView: true, userEvent: "select.pointer" });
    };
    return dom;
  }
}

const source = Decoration.mark({ class: "md-math-source" });
const delimiter = Decoration.mark({ class: "md-math-delimiter" });
function decorate(state, { from, to, focused }) {
  if (state.facet(sourceMode)) return Decoration.none;
  const ranges = [];
  syntaxTree(state).iterate({
    from,
    to,
    enter({ name, from, to }) {
      if (!isMath(name)) return;
      const display = name !== "InlineMath";
      const width = display ? 2 : 1;
      if (focused && state.selection.ranges.some((r) => r.from < to && r.to > from)) {
        ranges.push(
          source.range(from, to),
          delimiter.range(from, from + width),
          delimiter.range(to - width, to),
        );
      } else {
        const block = name === "BlockMath" || (display && standalone(state.doc.lineAt(from), from, to));
        const widget = new Formula(state.sliceDoc(from, to), display, block);
        ranges.push(Decoration.replace({ widget }).range(from, to));
      }
      return false;
    },
  });
  return Decoration.set(ranges, true);
}

function standalone(line, from, to) {
  return !line.text.slice(0, from - line.from).trim() && !line.text.slice(to - line.from).trim();
}

// Moving a single caret around the same formula or paragraph leaves all
// existing widgets and marks intact, so no decorations need rebuilding.
function editing(state) {
  const { main, ranges } = state.selection;
  if (!main.empty || ranges.length > 1) return null;
  const node = syntaxTree(state).resolveInner(main.head);
  return isMath(node.name) ? node.from : -1;
}

// Replacements spanning newlines must be direct (state) decorations in CM.
// Mirror only the viewport and focus in the field, so typing and cursor
// motion never trigger a walk of the whole document.
const syncView = StateEffect.define();
const preview = StateField.define({
  create(state) {
    const area = { from: 0, to: 4096, focused: false };
    return { area, decorations: decorate(state, area) };
  },
  update(value, tr) {
    const effect = tr.effects.find((e) => e.is(syncView));
    const { state, startState } = tr;
    if (
      !effect &&
      !tr.docChanged &&
      syntaxTree(startState) === syntaxTree(state) &&
      startState.facet(sourceMode) === state.facet(sourceMode)
    ) {
      if (!tr.selection || !value.area.focused || !value.decorations.size) return value;
      const previous = editing(startState);
      if (previous !== null && previous === editing(state)) return value;
    }
    const area = effect?.value ?? value.area;
    return { area, decorations: decorate(state, area) };
  },
  provide: (field) => EditorView.decorations.from(field, (value) => value.decorations),
});

const windowMargin = 1024;
function visibleWindow({ viewport, visibleRanges }) {
  // The viewport can include an entire enormous wrapped line. CM omits
  // off-screen parts of such lines from its visible ranges.
  if (!visibleRanges.length || viewport.to - viewport.from < 2 * maxLength) return viewport;
  return { from: visibleRanges[0].from, to: visibleRanges.at(-1).to };
}

const trackView = ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.sync(view);
    }
    update(update) {
      if (update.focusChanged || update.viewportChanged || update.docChanged) this.sync(update.view);
    }
    sync(view) {
      const { from, to, focused } = view.state.field(preview).area;
      const visible = visibleWindow(view);
      if (focused === view.hasFocus && from <= visible.from && to >= visible.to) return;
      if (this.pending) return;
      this.pending = true;
      queueMicrotask(() => {
        this.pending = false;
        if (this.destroyed) return;
        const { from, to } = visibleWindow(view);
        const area = {
          from: Math.max(0, from - windowMargin),
          to: to + windowMargin,
          focused: view.hasFocus,
        };
        view.dispatch({ effects: syncView.of(area) });
      });
    }
    destroy() {
      this.destroyed = true;
    }
  },
);

export const mathPreview = [preview, trackView];
