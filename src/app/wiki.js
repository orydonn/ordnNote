import {
  acceptCompletion,
  autocompletion,
  closeCompletion,
  CompletionContext,
  insertCompletionText,
  moveCompletionSelection,
  pickedCompletion,
} from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import { keymap } from "@codemirror/view";
import { nameKey } from "./model.js";
import { wikiTargets } from "./internalLinks.js";
import { mathSource } from "./math/math.js";

const target = /\[\[[^\[\]|`\n]*$/;
const dismissed = new WeakMap();

// Keep Escape effective while typing this target, without silencing the next [[.
function dismissLink(view) {
  const { state } = view;
  const match = new CompletionContext(state, state.selection.main.head, false).matchBefore(target);
  if (!match) return closeCompletion(view);
  if (!closeCompletion(view)) return false;
  dismissed.set(view, match.from);
  return true;
}

function literal(state, from) {
  const tree = syntaxTree(state);
  for (let node = tree.resolveInner(from, 1); node; node = node.parent) {
    if (["Escape", "InlineCode", "CodeBlock", "FencedCode"].includes(node.name)) return true;
  }
  // Markdown only creates InlineCode once the closing backticks have been typed.
  const line = state.doc.lineAt(from);
  const tick = line.text.lastIndexOf("`", from - line.from - 1);
  return tick >= 0 && !["CodeMark", "Escape"].includes(tree.resolveInner(line.from + tick, 1).name);
}

function insertLink(view, completion, from, to) {
  const { state } = view;
  const tail = state.sliceDoc(to, state.doc.lineAt(to).to);
  // When editing an existing link, replace its whole target and keep its alias.
  const rest = /^[^\[\]|]*(\|[^\[\]]*)?\]\]|^\]/.exec(tail);
  const text = completion.address + (rest?.[1] ?? "") + "]]";
  view.dispatch({
    ...insertCompletionText(state, text, from, to + (rest?.[0].length ?? 0)),
    annotations: pickedCompletion.of(completion),
  });
}

export function wikiSource(getNotes) {
  return (context) => {
    const { state } = context;
    if (state.readOnly || !state.selection.main.empty || state.selection.ranges.length !== 1) return null;
    const match = context.matchBefore(target);
    if (match && match.text.length > 2 && dismissed.get(context.view) === match.from) return null;
    dismissed.delete(context.view);
    if (!match || literal(state, match.from)) return null;

    const byPath = match.text.includes("/");
    const seen = new Set(),
      options = [];
    for (const { note, name, address, ambiguous } of wikiTargets(getNotes(), byPath)) {
      const key = nameKey(address);
      if (ambiguous || seen.has(key) || /[\[\]|\r\n]/.test(address)) continue;
      seen.add(key);
      options.push({
        label: byPath ? address : name,
        detail: byPath ? undefined : note.group,
        address,
        apply: insertLink,
      });
    }
    return {
      from: match.from + 2,
      options,
      validFor: (text) => text.includes("/") === byPath && !/[\[\]|`\n]/.test(text),
    };
  };
}

export function wikiLinks(getNotes) {
  return [
    autocompletion({
      override: [wikiSource(getNotes), mathSource],
      icons: false,
      defaultKeymap: false,
      activateOnTypingDelay: 0,
      interactionDelay: 0,
    }),
    keymap.of([
      { key: "ArrowUp", run: moveCompletionSelection(false) },
      { key: "ArrowDown", run: moveCompletionSelection(true) },
      { key: "Enter", run: acceptCompletion },
      { key: "Tab", run: acceptCompletion },
      { key: "Escape", run: dismissLink },
    ]),
  ];
}
