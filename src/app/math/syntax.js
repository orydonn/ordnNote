import { ParseContext, syntaxTree } from "@codemirror/language";

export const maxLength = 4096;
const maxLines = 64;

// Find the first unescaped delimiter. Never pair a stray $ with one inside code.
function closing(text, start, width, multiline = false) {
  const end = Math.min(text.length, start + maxLength + 1);
  let lines = 1;
  for (let i = start; i < end; i++) {
    const ch = text[i];
    if (ch === "\n") {
      if (!multiline || ++lines > maxLines) return -1;
    } else if (ch === "\\" && text[i + 1] !== "\n") i++;
    else if (ch === "`" || (ch === "~" && text.startsWith("~~~", i))) return -1;
    else if (ch === "$") {
      if (width === 2) return text[i + 1] === "$" ? i : -1;
      // The second price in "$5 and $10" cannot be a closing delimiter.
      return /\s/.test(text[i - 1]) || /\d/.test(text[i + 1]) ? -1 : i;
    }
  }
  return -1;
}

function inline(cx, ch, pos) {
  if (ch !== 36) return -1;
  const i = pos - cx.offset;
  const { text } = cx;
  let start = i + 1;
  while (text[start] === "$") start++;
  const width = start - i;
  if (width > 2 || (width === 1 && /\s/.test(text[start]))) return cx.offset + start;
  const end = closing(text, start, width);
  if (end < 0 || !text.slice(start, end).trim()) return cx.offset + start;
  return cx.addElement(cx.elt(width === 1 ? "InlineMath" : "DisplayMath", pos, cx.offset + end + width));
}

function startsBlock(cx, line, leaf) {
  if (line.next !== 36 || cx.depth !== 1 || !line.text.startsWith("$$", line.pos)) return false;
  // Single-line display math is handled by the inline parser, even in prose.
  if (closing(line.text, line.pos + 2, 2) >= 0) return false;
  // An inline code span may continue across line breaks. Don't interrupt
  // its paragraph before the Markdown inline parser has a chance to see it.
  if (leaf) {
    let open = 0;
    for (const [run] of leaf.content.slice(-maxLength).matchAll(/\\.|`+/g)) {
      if (run[0] !== "`") continue;
      if (!open) open = run.length;
      else if (open === run.length) open = 0;
    }
    if (open) return false;
  }
  return true;
}

function block(cx, line) {
  if (!startsBlock(cx, line)) return false;
  const doc = ParseContext.get()?.state.doc;
  if (!doc) return false;
  const from = cx.lineStart + line.pos;
  // Look ahead before advancing the Markdown parser. An unfinished $$ must
  // leave the rest of the document (including its fenced code) intact.
  const text = doc.sliceString(from, from + maxLength + 4);
  const end = closing(text, 2, 2, true);
  if (end < 0 || !text.slice(2, end).trim()) return false;
  const to = from + end + 2;
  const last = doc.lineAt(to);
  if (last.text.slice(to - last.from).trim()) return false;
  do {
    if (!cx.nextLine()) break;
  } while (cx.lineStart < to);
  cx.addElement(cx.elt("BlockMath", from, to));
  return true;
}

// Math is opaque to Markdown. Emphasis, task boxes and wiki links inside
// LaTeX must not introduce their own replacement decorations.
export const mathMarkdown = {
  defineNodes: ["InlineMath", "DisplayMath", { name: "BlockMath", block: true }],
  parseInline: [{ name: "Math", parse: inline }],
  parseBlock: [{ name: "BlockMath", parse: block, endLeaf: startsBlock }],
};

export const isMath = (name) => name === "InlineMath" || name === "DisplayMath" || name === "BlockMath";

export const isCode = (name) => name === "InlineCode" || name === "CodeBlock" || name === "FencedCode";

export function inCode(state, pos, side = -1) {
  const tree = syntaxTree(state);
  for (let node = tree.resolveInner(pos, side); node; node = node.parent) {
    if (!isCode(node.name)) continue;
    if (node.to !== pos || node.name === "CodeBlock") return true;
    // At EOF the caret can be at the end of an unfinished code fence.
    return (
      node.name === "FencedCode" && (node.lastChild?.name !== "CodeMark" || node.lastChild.from === node.from)
    );
  }
  // Also avoid completing after an as yet unmatched Markdown backtick.
  const line = state.doc.lineAt(pos);
  if (pos === line.from) return false;
  const tick = line.text.lastIndexOf("`", pos - line.from - 1);
  return tick >= 0 && !["CodeMark", "Escape"].includes(tree.resolveInner(line.from + tick, 1).name);
}

// While the user types "\", even an existing closing dollar temporarily
// becomes escaped. Also offer completions before the closing mark is typed.
export function inMath(state, pos) {
  const tree = syntaxTree(state);
  const node = tree.resolveInner(pos, -1);
  if (isMath(node.name)) {
    const width = node.name === "InlineMath" ? 1 : 2;
    return node.from + width <= pos && pos <= node.to - width;
  }
  if (inCode(state, pos)) return false;
  const start = Math.max(0, pos - maxLength);
  const prefix = state.sliceDoc(start, pos);
  const i = prefix.lastIndexOf("$");
  if (i < 0) return false;
  const mark = tree.resolveInner(start + i, 1).name;
  if (isMath(mark) || ["Escape", "URL", "WikiLink", "CodeMark"].includes(mark)) return false;
  if (inCode(state, start + i, 1)) return false;
  const tail = prefix.slice(i + 1);
  if (prefix[i - 1] === "$") return !/`|~~~/.test(tail) && tail.split("\n").length <= maxLines;
  return !/^\s|[\n`]|^\d+(?:[.,]\d+)?\s+\p{L}/u.test(tail);
}
