import { nameKey, normalizeWorkspace, title } from "./model.js";
import { readCanvas } from "./canvas/board.js";

export const documentKinds = { markdown: "Заметка", canvas: "Холст", kanban: "Канбан" };
export const dragType = "application/x-ordnnote-id";
export function scene(elements = []) {
  return JSON.stringify({
    type: "excalidraw",
    version: 2,
    source: "ordnNote",
    elements,
    appState: { viewBackgroundColor: "#e6edf5" },
    files: {},
  });
}

export function documentFields(kind, notes, base = documentKinds[kind]) {
  if (kind === "markdown") return { text: "" };
  const names = new Set(notes.map((n) => nameKey(title(n))));
  let name = base;
  for (let i = 2; names.has(nameKey(name)); i++) name = base + " " + i;
  return { kind, text: "# " + name + "\n\n", ...(kind === "canvas" && { drawing: scene() }) };
}

export function migrateBoards(initial, convertBoard) {
  const { prefs, notes } = initial;
  if (!prefs.canvas?.boards?.length || prefs.canvasMigrated) return initial;
  const group = prefs.groups.find((g) => nameKey(g) === "холсты") ?? "Холсты";
  const { boards } = readCanvas(prefs.canvas, notes);
  const added = [];
  for (const board of boards) {
    const base = board.name.replace(/[\r\n]+/g, " ").trim() || "Холст";
    added.push({
      id: crypto.randomUUID(),
      group,
      star: false,
      updated: Date.now(),
      ...documentFields("canvas", [...notes, ...added], base),
      drawing: convertBoard(board, notes),
    });
  }
  // Retain original boards as a backup. Commit the marker alongside every converted file.
  return normalizeWorkspace({ notes: [...notes, ...added], prefs: { ...prefs, canvasMigrated: true } });
}
