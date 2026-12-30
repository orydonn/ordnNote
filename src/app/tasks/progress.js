import { Decoration, WidgetType } from "@codemirror/view";
import { doingSuffix, statuses } from "./markdown.js";

class Completion extends WidgetType {
  constructor(done, total) {
    super();
    this.done = done;
    this.total = total;
  }
  eq(other) {
    return this.done === other.done && this.total === other.total;
  }
  toDOM() {
    const label = document.createElement("span");
    label.className = "completion";
    label.style.setProperty("--completed", (100 * this.done) / this.total + "%");
    label.append(document.createElement("i"), `${this.done} из ${this.total}`);
    return label;
  }
}

// Only inspect lists directly following a visible heading. A selection change
// reuses the parse tree, whereas edits and further parsing produce a new one.
const progress = new WeakMap();
export function taskProgress(tree, doc, mark) {
  const heading = mark.parent;
  const setext = heading.name.startsWith("SetextHeading");
  if (!setext && mark.from !== heading.from) return null; // Closing ATX hashes.
  let cache = progress.get(tree);
  if (!cache) progress.set(tree, (cache = new Map()));
  if (cache.has(heading.from)) return cache.get(heading.from);

  let done = 0,
    total = 0;
  for (let list = heading.nextSibling; list; list = list.nextSibling) {
    if (list.name === "QuoteMark") continue;
    if (list.name !== "BulletList" && list.name !== "OrderedList") break;
    list.cursor().iterate(({ name, from }) => {
      if (name === "TaskMarker") {
        total++;
        if (doc.sliceString(from + 1, from + 2) !== " ") done++;
      }
      return name === "BulletList" || name === "OrderedList" || name === "ListItem" || name === "Task";
    });
  }
  const end = setext ? doc.lineAt(mark.from).from - 1 : heading.to;
  const range = total ? Decoration.widget({ widget: new Completion(done, total), side: 1 }).range(end) : null;
  cache.set(heading.from, range);
  return range;
}

class Working extends WidgetType {
  toDOM() {
    const label = document.createElement("span");
    label.className = "working";
    label.textContent = statuses.doing;
    return label;
  }
}
export const working = new Working();

// A matching line ending can also be inside a multiline inline code span.
export function doingComment(tree, line) {
  const match = doingSuffix.exec(line.text);
  if (!match) return null;
  const from = line.from + match.index;
  const comment = tree.resolve(from + 1, 1);
  return comment.name === "Comment" && comment.from === from + 1 && comment.to === from + match[0].length
    ? { from, to: comment.to }
    : null;
}
