import { Facet, StateField, StateEffect } from "@codemirror/state";
import { EditorView, WidgetType, Decoration, ViewPlugin } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { sourceMode } from "./live.js";
import { Plot } from "./plotBlock.js";
import { isProjectTasksBlock } from "./syntax.js";

// CodeMirror owns the block positions. React portals render their live contents
// from the workspace, never from a snapshot stored in a cached EditorState.
class TaskWidget extends WidgetType {
  eq() {
    return true;
  }
  get estimatedHeight() {
    return 180;
  }
  toDOM() {
    const host = document.createElement("section");
    host.className = "md-project-tasks";
    host.setAttribute("aria-label", "Задачи проекта");
    return host;
  }
}

const taskHosts = ViewPlugin.define((view) => ({
  targets: null,
  docViewUpdate() {
    if (!this.targets && !view.state.field(blocks).tasks) return;
    const targets = Array.from(view.contentDOM.querySelectorAll(".md-project-tasks"));
    if (targets.length === this.targets?.length && targets.every((el, i) => el === this.targets[i])) return;
    this.targets = targets.length ? targets : null;
    this.onChange?.(this.targets);
  },
}));

export function watchTaskHosts(view, onChange) {
  const plugin = view.plugin(taskHosts);
  plugin.docViewUpdate();
  plugin.onChange = onChange;
  onChange(plugin.targets);
  return !!plugin.targets;
}

function blocksIn(state) {
  const items = [];
  const doc = state.doc;
  syntaxTree(state).iterate({
    enter(ref) {
      if (ref.name === "Document") return;
      if (ref.name !== "FencedCode" || ref.node.lastChild?.name !== "CodeMark") return false;
      const { from, to } = ref;
      const first = doc.lineAt(from).text;
      if (first.includes("```project-tasks") && isProjectTasksBlock(state.sliceDoc(from, to))) {
        items.push({ from, to, tasks: true });
      } else if (to - from <= 13000 && /^\s*```plot\s*$/.test(first)) {
        const lines = state
          .sliceDoc(from, to)
          .split("\n")
          .slice(1, -1)
          .map((s) => s.trim())
          .filter(Boolean);
        if (lines.length && lines.length <= 12) items.push({ from, to, lines });
      }
      return false;
    },
  });
  return items;
}

const focus = StateEffect.define();
const openPlot = Facet.define({ combine: (values) => values[0] });

function build(state, focused, items = blocksIn(state)) {
  const decorations = [];
  if (!state.facet(sourceMode)) {
    for (const { from, to, lines, tasks } of items) {
      if (
        focused &&
        state.selection.ranges.some((s) =>
          tasks ? s.to > from && s.from < to : s.to >= from && s.from <= to,
        )
      )
        continue;
      const widget = tasks ? new TaskWidget() : new Plot(from, to, lines, state.facet(openPlot));
      decorations.push(Decoration.replace({ block: true, widget }).range(from, to));
    }
  }
  return {
    tree: syntaxTree(state),
    items,
    focused,
    tasks: items.some((item) => item.tasks),
    decorations: Decoration.set(decorations),
  };
}
const blocks = StateField.define({
  create: (state) => build(state, false),
  update(prev, tr) {
    const focused = tr.effects.find((e) => e.is(focus))?.value ?? prev.focused;
    if (tr.docChanged || syntaxTree(tr.state) !== prev.tree) return build(tr.state, focused);
    if (focused === prev.focused && !tr.reconfigured && (!tr.selection || !prev.items.length)) return prev;
    return build(tr.state, focused, prev.items);
  },
  provide: (field) => EditorView.decorations.from(field, (v) => v.decorations),
});
export function blockExtension(open) {
  return [
    openPlot.of(open),
    EditorView.focusChangeEffect.of((_, hasFocus) => focus.of(hasFocus)),
    blocks,
    taskHosts,
  ];
}
