// The renderer replaces changed notes immutably. Keep the last acknowledged snapshot
// so a failed write or a second edit during the debounce never drops a prior change.
export function patchSince(saved, current) {
  const patch = { notes: [] };
  if (current.prefs !== saved.prefs) patch.prefs = current.prefs;
  if (current.notes === saved.notes) return patch;
  const reordered =
    current.notes.length !== saved.notes.length || current.notes.some((n, i) => n.id !== saved.notes[i].id);
  if (reordered) {
    patch.order = current.notes.map((n) => n.id);
    const previous = new Map(saved.notes.map((n) => [n.id, n]));
    patch.notes = current.notes.filter((n) => n !== previous.get(n.id));
  } else patch.notes = current.notes.filter((n, i) => n !== saved.notes[i]);
  return patch;
}

// Board edits use absolute Markdown. Send only the changed span to CodeMirror,
// preserving selection, scroll and undo for the rest of the open document.
export function changedSpan(text, next) {
  let from = 0,
    to = text.length,
    end = next.length;
  while (from < to && from < end && text[from] === next[from]) from++;
  while (to > from && end > from && text[to - 1] === next[end - 1]) {
    to--;
    end--;
  }
  return { from, to, insert: next.slice(from, end) };
}
