import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { inlineDestination, markdownLink, wikiLink } from "./internalLinks.js";
import { nameKey } from "./model.js";
import { extras, isProjectTasksBlock } from "./syntax.js";
import { mathMarkdown } from "./math/syntax.js";

const { language } = markdown({ base: markdownLanguage, extensions: [extras, mathMarkdown] });
const parsed = new WeakMap();

function treeFor(text) {
  if (!text.includes("$$")) return language.parser.parse(text);
  // BlockMath needs the editor's ParseContext for multiline lookahead.
  // Preserve CRs so task offsets still refer to the original string.
  const state = EditorState.create({ doc: text, extensions: [language, EditorState.lineSeparator.of("\n")] });
  return ensureSyntaxTree(state, text.length, Infinity);
}

// Share a single parse across tasks and the graph. Retain the locations and
// unresolved links only, so large Markdown trees can be collected immediately.
export function indexNote(note) {
  const { text } = note;
  const previous = parsed.get(note);
  if (previous?.text === text) return previous;
  const keys = new Set(),
    links = [],
    markers = [];
  let projectTasks = false;
  const hasQuery = text.includes("```project-tasks");
  if (hasQuery || text.includes("[[") || text.includes("](") || /\[[ xX]\]/.test(text)) {
    treeFor(text).iterate({
      enter(ref) {
        const { name, from, to } = ref;
        if (hasQuery && name === "FencedCode" && ref.node.parent?.name === "Document") {
          if (isProjectTasksBlock(text.slice(from, to))) projectTasks = true;
          return false;
        }
        if (name === "Image") return false;
        if (name === "WikiLink") {
          const link = wikiLink(text.slice(from + 2, to - 2));
          if (!link) return;
          const key = nameKey(link.target);
          if (!keys.has(key)) links.push(link);
          keys.add(key);
        } else if (name === "Link") {
          const url = inlineDestination(ref.node)?.url;
          if (!url) return;
          const link = markdownLink(text.slice(url.from, url.to));
          if (link) links.push(link);
          return false; // A wiki-like label is not a second destination.
        } else if (name === "TaskMarker") {
          const item = ref.node.parent.parent;
          markers.push({ from, to, itemFrom: item.from, itemTo: item.to });
        }
      },
    });
  }
  const value = { text, keys, links, markers, projectTasks };
  parsed.set(note, value);
  return value;
}

export function prepareIndex(notes) {
  if (!notes.length || !window.requestIdleCallback) return;
  let cursor = 0;
  function batch(deadline) {
    const until = performance.now() + 5;
    do {
      const note = notes[cursor++];
      if (note.text.length < 65536) indexNote(note);
    } while (cursor < notes.length && deadline.timeRemaining() > 1 && performance.now() < until);
    if (cursor < notes.length) ticket = requestIdleCallback(batch);
  }
  let ticket = requestIdleCallback(batch);
  return () => cancelIdleCallback(ticket);
}
