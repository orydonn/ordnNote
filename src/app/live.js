import { doingComment, taskProgress, working } from "./tasks/progress.js";
import { isProjectTasksBlock } from "./syntax.js";
import { inlineDestination, markdownLink, wikiLink } from "./internalLinks.js";
import { Facet } from "@codemirror/state";
import { syntaxTree } from "@codemirror/language";
import { Decoration, ViewPlugin, WidgetType } from "@codemirror/view";

export { extras } from "./syntax.js";
export const sourceMode = Facet.define({ combine: (values) => values[0] ?? false });

export function clickedLink(event, state) {
  if (event.altKey || state.facet(sourceMode)) return null;
  const el = event.target.closest("[data-wiki], [data-md]");
  if (!el || (el.classList.contains("editing") && !event.metaKey && !event.ctrlKey)) return null;
  return el.dataset.wiki !== undefined ? wikiLink(el.dataset.wiki) : markdownLink(el.dataset.md);
}

class TaskBox extends WidgetType {
  constructor(done, mark, doing) {
    super();
    this.doing = !done && doing;
    this.done = done;
    this.mark = mark;
  }
  eq(other) {
    return this.done === other.done && this.mark === other.mark && this.doing === other.doing;
  }
  toDOM(view) {
    const box = document.createElement("button");
    box.type = "button";
    box.className = this.doing ? "md-check in-progress" : "md-check";
    if (this.doing) box.title = "В работе";
    box.setAttribute("role", "checkbox");
    box.setAttribute("aria-checked", String(this.done));
    box.setAttribute("aria-label", this.done ? "Снять отметку" : "Отметить выполненной");
    box.onmousedown = (e) => e.preventDefault();
    box.onclick = () => {
      const at = this.mark + 1;
      if (!/^\[[ xX]\]$/.test(view.state.sliceDoc(at - 1, at + 2))) return;
      const changes = [{ from: at, to: at + 1, insert: this.done ? " " : "x" }];
      const line = view.state.doc.lineAt(at);
      const status = doingComment(syntaxTree(view.state), line);
      // An untitled task still needs a space after the closing bracket.
      if (status) changes.push({ from: Math.max(status.from, this.mark + 4), to: status.to });
      view.dispatch({
        changes,
        userEvent: "input.toggle",
      });
    };
    return box;
  }
}
const styles = {
  StrongEmphasis: "md-bold",
  Emphasis: "md-italic",
  Strikethrough: "md-strike",
  InlineCode: "md-code",
};
const delimiters = new Set(["EmphasisMark", "StrikethroughMark", "CodeMark"]);

function decorate(view) {
  const { state } = view,
    { doc } = state,
    tree = syntaxTree(state);
  const source = state.facet(sourceMode),
    ranges = [];
  const { from: visibleStart, to: visibleEnd } = view.viewport;
  const selected = (a, b) =>
    source ||
    (view.hasFocus &&
      state.selection.ranges.some((sel) =>
        sel.empty ? sel.head >= a && sel.head < b : sel.to > a && sel.from < b,
      ));
  const mark = (a, b, cls, attrs) => {
    if (b > a) ranges.push(Decoration.mark({ class: cls, attributes: attrs }).range(a, b));
  };
  const lineStyle = (at, cls) => ranges.push(Decoration.line({ class: cls }).range(at));
  const hide = (a, b, widget) => {
    if (b > a) ranges.push(Decoration.replace({ widget }).range(a, b));
  };
  const spaceAfter = (pos) => pos + (state.sliceDoc(pos, pos + 1) === " " ? 1 : 0);
  const lineActive = (line) => selected(line.from, line.to + 1);
  // The tags and link rows are ordinary, editable Markdown, with compact spacing at the top.
  if (!source) {
    for (let i = 2; i <= Math.min(3, doc.lines); i++) {
      const line = doc.line(i);
      if (
        i === 2 &&
        /^#[\p{L}\p{N}_\/-]+(?:\s+#[\p{L}\p{N}_\/-]+)*\s*$/u.test(line.text) &&
        /^# /.test(doc.line(1).text)
      )
        lineStyle(line.from, "md-meta");
      if (/^# /.test(doc.line(1).text) && /^\[\[[^\]]+\]\](?:\s*\[\[[^\]]+\]\])*\s*$/.test(line.text))
        lineStyle(line.from, "md-links");
    }
  }
  let labelEnd = 0;
  tree.iterate({
    from: visibleStart,
    to: visibleEnd,
    enter(ref) {
      const { name, from, to } = ref;
      if (styles[name]) {
        mark(from, to, styles[name]);
        return;
      }
      if (delimiters.has(name)) {
        const parent = ref.node.parent;
        if (!selected(parent.from, parent.to) && parent.name !== "FencedCode") hide(from, to);
        else mark(from, to, "md-punct");
        return;
      }
      switch (name) {
        case "HeaderMark": {
          const line = doc.lineAt(from);
          const progress = !source && taskProgress(tree, doc, ref.node);
          if (progress) ranges.push(progress);
          const level = ref.node.parent.name.at(-1);
          lineStyle(line.from, "md-heading md-h" + level);
          if (lineActive(line)) mark(from, to, "md-punct");
          else hide(from, from === line.from ? spaceAfter(to) : to);
          break;
        }
        case "ListMark": {
          const line = doc.lineAt(from),
            task = ref.node.nextSibling?.getChild("TaskMarker");
          if (task) {
            const done = state.sliceDoc(task.from + 1, task.from + 2) !== " ";
            const status = !source && doingComment(tree, line);
            if (status) {
              if (!selected(status.from + 1, line.to + 1))
                hide(status.from, status.to, done ? undefined : working);
              else mark(status.from, line.to, "md-punct");
            }
            if (!selected(from, task.to)) {
              if (to - from > 1) mark(from, to, "md-listmark");
              hide(
                to - from > 1 ? task.from : from,
                status?.from === task.to ? task.to : spaceAfter(task.to),
                new TaskBox(done, task.from, !!status),
              );
            } else mark(from, task.to, "md-listmark");
            if (done) {
              mark(task.to, line.to, "md-done");
              mark(from, task.to, "md-tick");
            }
          } else if (!selected(from, to) && to - from === 1) mark(from, to, "md-bullet");
          else mark(from, to, "md-listmark");
          lineStyle(line.from, "md-list");
          break;
        }
        case "QuoteMark": {
          const line = doc.lineAt(from);
          lineStyle(line.from, "md-quote");
          if (lineActive(line)) mark(from, to, "md-listmark");
          else hide(from, spaceAfter(to));
          break;
        }
        case "HorizontalRule": {
          if (!lineActive(doc.lineAt(from))) mark(from, to, "md-hr");
          else mark(from, to, "md-punct");
          break;
        }
        case "CodeBlock":
        case "FencedCode": {
          const first = doc.lineAt(from),
            last = doc.lineAt(to);
          if (!source && /^\s*```plot\s*$/.test(first.text)) return false;
          if (
            !source &&
            first.text.includes("```project-tasks") &&
            ref.node.parent?.name === "Document" &&
            isProjectTasksBlock(state.sliceDoc(from, to))
          )
            return false;
          const totalStart = Math.max(first.number, doc.lineAt(visibleStart).number);
          const totalEnd = Math.min(last.number, doc.lineAt(visibleEnd).number);
          const closed = first.number !== last.number && ref.node.lastChild?.name === "CodeMark";
          for (let i = totalStart; i <= totalEnd; i++) {
            const line = doc.line(i);
            lineStyle(line.from, "md-codeblock");
            if (name === "FencedCode" && (i === first.number || (i === last.number && closed))) {
              if (!selected(first.from, last.to + 1)) {
                lineStyle(line.from, "md-fence");
                if (i === first.number) hide(from, ref.node.firstChild.to);
                else hide(line.from, line.to);
              } else mark(line.from, line.to, "md-punct");
            }
          }
          return false;
        }
        case "Highlight":
          if (!selected(from, to)) {
            hide(from, from + 2);
            hide(to - 2, to);
          }
          mark(from, to, "md-highlight");
          break;
        case "NoteTag":
          mark(from, to, "md-tag");
          break;
        case "Image":
          return false;
        case "WikiLink": {
          if (from < labelEnd) return false;
          const value = state.sliceDoc(from + 2, to - 2);
          const link = wikiLink(value);
          if (!link) return false;
          const bar = value.indexOf("|");
          const active = selected(from, to);
          if (!active) {
            const alias = bar >= 0 && bar + 1 < value.length;
            hide(from, from + 2 + (alias ? bar + 1 : 0));
            hide(to - 2, to);
          }
          mark(from, to, "md-wiki" + (active ? " editing" : ""), {
            "data-wiki": link.target,
            title: link.target + " · ⌥ для правки",
          });
          return false;
        }
        case "Link": {
          const destination = inlineDestination(ref.node);
          if (!destination) break;
          const { end, url } = destination;
          labelEnd = end.from;
          const dest = state.sliceDoc(url.from, url.to);
          const internal = markdownLink(dest);
          const single = doc.lineAt(to).from <= from;
          if (!single && !internal) break;
          const active = selected(from, to);
          if (single && !active && (!internal || end.from > from + 1)) {
            hide(from, from + 1);
            hide(end.from, to);
          }
          if (internal) {
            mark(from, to, "md-url md-wiki" + (active ? " editing" : ""), {
              "data-md": dest,
              title: dest + " · ⌥ для правки",
            });
          } else mark(from + 1, end.from, "md-url", { "data-url": dest, title: "⌘ + щелчок · " + dest });
          break;
        }
        case "URL":
          if (from < labelEnd) break;
          mark(from, to, "md-url", { "data-url": state.sliceDoc(from, to) });
          break;
      }
    },
  });
  return Decoration.set(ranges, true);
}
export const livePreview = ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.decorations = decorate(view);
    }
    update(u) {
      if (
        u.docChanged ||
        u.viewportChanged ||
        u.selectionSet ||
        u.focusChanged ||
        u.state.facet(sourceMode) !== u.startState.facet(sourceMode) ||
        syntaxTree(u.startState) !== syntaxTree(u.state)
      )
        this.decorations = decorate(u.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);
