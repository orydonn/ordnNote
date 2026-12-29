import { doingSuffix } from "./tasks/markdown.js";
import { isolateHistory } from "@codemirror/commands";
import { deleteMarkupBackward, insertNewlineContinueMarkupCommand } from "@codemirror/lang-markdown";
import { syntaxTree } from "@codemirror/language";
import { EditorSelection } from "@codemirror/state";

function format({ state, dispatch }, spec) {
  if (state.readOnly) return false;
  dispatch(
    state.update(spec, {
      userEvent: "input.format",
      annotations: isolateHistory.of("full"),
      scrollIntoView: true,
    }),
  );
  return true;
}

// Use parsed boundaries to distinguish *italic* from **bold**, even when nested.
function surrounding(state, range, type) {
  for (let node = syntaxTree(state).resolveInner(range.from, 1); node; node = node.parent) {
    if (node.name !== type || !node.firstChild || !node.lastChild) continue;
    const start = node.firstChild.to;
    const end = type === "Link" ? node.getChildren("LinkMark")[1]?.from : node.lastChild.from;
    if (end == null) continue;
    if (
      (range.from >= start && range.to <= end) ||
      (type === "Link" && range.empty && range.to < node.to) ||
      (range.from === node.from && range.to === node.to)
    )
      return { from: node.from, to: node.to, start, end };
  }
}

function inline(type, open, close = open) {
  return (view) => {
    const { state } = view;
    return format(
      view,
      state.changeByRange((r) => {
        const mark = surrounding(state, r, type);
        if (mark) {
          const { from, to, start, end } = mark;
          // Remove only the two marks. Multiple cursors may share the same span.
          const map = (pos) => from + Math.min(end - start, Math.max(0, pos - start));
          const range = EditorSelection.range(map(r.anchor), map(r.head));
          return {
            changes: [
              { from, to: start },
              { from: end, to },
            ],
            range,
          };
        }

        // An empty pair (e.g. ****) isn't recognized as emphasis yet.
        if (
          r.empty &&
          r.from >= open.length &&
          state.sliceDoc(r.from - open.length, r.to + close.length) === open + close
        ) {
          const from = r.from - open.length;
          return { changes: { from, to: r.to + close.length }, range: EditorSelection.cursor(from) };
        }
        const selection = state.sliceDoc(r.from, r.to);
        const text = selection.trim();
        const from = r.from + selection.indexOf(text);
        const to = from + text.length;
        const start = from + open.length;
        const range =
          type === "Link" && text
            ? EditorSelection.cursor(start + text.length + 2)
            : EditorSelection.range(start, start + text.length);
        return { changes: { from, to, insert: open + text + close }, range };
      }),
    );
  };
}

export const bold = inline("StrongEmphasis", "**");
export const italic = inline("Emphasis", "*");
export const strike = inline("Strikethrough", "~~");
export const inlineCode = inline("InlineCode", "`");
export const link = inline("Link", "[", "]()");

// Touch only the prefix, so CodeMirror can map the existing selection through the edits.
function lines(pattern, marker) {
  return (view) => {
    const { state } = view;
    const edits = [];
    let last = 0;
    let count = 0;
    for (const { from, to } of state.selection.ranges) {
      const end = state.doc.lineAt(Math.max(from, to - 1)).number;
      for (let n = Math.max(last + 1, state.doc.lineAt(from).number); n <= end; n++) {
        const line = state.doc.line(n);
        const indent = line.text.match(/^[ \t]*/)[0].length;
        const pos = line.from + indent;
        const prefix = line.text.slice(indent).match(pattern)?.[0] ?? "";
        const insert = marker(prefix, ++count);
        edits.push({ from: pos, to: pos + prefix.length, insert });
        if (/\[[ xX]\]/.test(prefix) && !insert.includes("[ ]")) {
          const status = doingSuffix.exec(line.text);
          if (status && line.from + status.index >= pos + prefix.length)
            edits.push({ from: line.from + status.index, to: line.from + status.index + status[0].length });
        }
      }
      last = end;
    }
    const changes = state.changes(edits);
    return format(view, { changes, selection: state.selection.map(changes, 1) });
  };
}

const list = /^(?:[-+*]|\d{1,9}[.)])\s+(?:\[[xX ]\](?:\s+|$))?/;
export const heading = lines(/^#{1,6}(?:\s+|$)/, (s) => (s.trim() === "##" ? "" : "## "));
export const quote = lines(/^> ?/, (s) => (s ? "" : "> "));
export const toggleBullet = lines(list, (s) => (/^[-+*]\s+$/.test(s) ? "" : "- "));
export const toggleNumbered = lines(list, (s, n) => (/^\d+[.)]\s+$/.test(s) ? "" : n + ". "));
export const toggleTask = lines(list, (s) => {
  if (/\[[xX]\]/.test(s)) return "";
  if (s.includes("[ ]")) return s.replace("[ ]", "[x]");
  return (s || "- ") + "[ ] ";
});

const continueMarkdown = insertNewlineContinueMarkupCommand({ nonTightLists: false });
function enter(view) {
  const { state, dispatch } = view;
  if (state.readOnly) return false;
  // The parser treats a bare checkbox without its trailing space as ordinary text.
  // Check for a real list or quote marker to avoid touching fenced code.
  const { main, ranges } = state.selection;
  const line = state.doc.lineAt(main.from);
  if (ranges.length === 1 && main.empty && line.text.includes("<!-- ordn:doing -->")) {
    const status = doingSuffix.exec(line.text);
    if (
      status &&
      main.from === line.from + status.index &&
      /^\s*(?:[-+*]|\d+[.)])\s+\[[ xX]\]/.test(line.text)
    ) {
      // The hidden suffix belongs to the task above the newly created list item.
      const end = state.update({ selection: { anchor: line.to } }).state;
      return enter({
        state: end,
        dispatch(tr) {
          dispatch(
            state.update({
              changes: tr.changes,
              selection: tr.newSelection,
              userEvent: "input",
              scrollIntoView: true,
            }),
          );
        },
      });
    }
  }
  if (ranges.length === 1 && main.empty && main.from === line.to) {
    const node = syntaxTree(state).resolveInner(line.from, 1).name;
    if (
      (node === "QuoteMark" && /^>\s*$/.test(line.text)) ||
      (node === "ListMark" && /^(?:[-+*]|\d+[.)])\s+\[[ xX]\]\s*$/.test(line.text))
    ) {
      dispatch(
        state.update({ changes: { from: line.from, to: line.to }, userEvent: "input", scrollIntoView: true }),
      );
      return true;
    }
    // CodeMirror increments ordered markers but only resets task boxes on bullet lists.
    if (node === "ListMark" && /^\d+[.)]\s+\[[ xX]\]\s/.test(line.text)) {
      return continueMarkdown({
        state,
        dispatch(tr) {
          dispatch(
            state.update(
              { changes: tr.changes, selection: tr.newSelection },
              {
                sequential: true,
                changes: { from: tr.newSelection.main.head, insert: "[ ] " },
                selection: { anchor: tr.newSelection.main.head + 4 },
                userEvent: "input",
                scrollIntoView: true,
              },
            ),
          );
        },
      });
    }
  }
  return continueMarkdown(view);
}

// CodeMirror also resolves these by physical key code for non-Latin layouts.
export const formattingKeys = [
  { key: "Mod-b", run: bold },
  { key: "Mod-i", run: italic },
  { key: "Mod-Shift-x", run: strike },
  { key: "Mod-Shift-c", run: inlineCode },
  { key: "Mod-Shift-k", run: link },
  { key: "Mod-Enter", run: toggleTask },
  { key: "Mod-Shift-8", run: toggleBullet },
  { key: "Mod-Shift-7", run: toggleNumbered },
  { key: "Enter", run: enter },
  { key: "Backspace", run: deleteMarkupBackward },
];
