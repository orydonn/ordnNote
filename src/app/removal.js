import { inGroup } from "./model.js";
import { revealPath } from "./folders.js";

function remainingHistory({ stack, pos }, activeId, visible) {
  if (activeId === null) return { stack: [], pos: -1 };

  // Replace the current visit without losing forward navigation. Removing a
  // project can make repeated visits adjacent on either side of the cursor.
  const visits = [];
  function visit(id) {
    if (visible(id) && visits.at(-1) !== id) visits.push(id);
  }
  stack.slice(0, pos).forEach(visit);
  visit(activeId);
  const current = visits.length - 1;
  stack.slice(pos + 1).forEach(visit);
  return { stack: visits, pos: current };
}

export function planRemoval(data, history, target) {
  const keys = target && typeof target === "object" && !Array.isArray(target) ? Reflect.ownKeys(target) : [];
  const [field] = keys;
  if (keys.length !== 1 || (field !== "id" && field !== "group"))
    throw new Error("Некорректная цель удаления");
  const value = target[field];
  if (typeof value !== "string" || !value.trim()) throw new Error("Некорректная цель удаления");

  const prefs = { ...data.prefs };
  if (field === "group") {
    if (!prefs.groups.includes(value)) throw new Error("Проект не найден");
    prefs.groups = prefs.groups.filter((group) => !inGroup(group, value));
    prefs.folded = prefs.folded.filter((group) => !inGroup(group, value));
  }

  const ids = [];
  const remaining = new Map();
  for (const note of data.notes) {
    if (field === "group" ? inGroup(note.group, value) : note.id === value) ids.push(note.id);
    else remaining.set(note.id, note);
  }
  if (field === "id" && !ids.length) throw new Error("Документ не найден");

  const notes = ids.length ? [...remaining.values()] : data.notes;
  prefs.archived = prefs.archived.filter((id) => remaining.has(id));
  const archived = new Set(prefs.archived);
  const visible = (id) => remaining.has(id) && !archived.has(id);
  const tabs = prefs.tabs.filter(visible);
  if (!visible(prefs.activeId)) {
    const index = prefs.tabs.indexOf(prefs.activeId);
    const right = prefs.tabs.slice(index + 1).find(visible);
    prefs.activeId = right ?? tabs.at(-1) ?? notes.find((n) => visible(n.id))?.id ?? null;
    const active = remaining.get(prefs.activeId);
    if (active) prefs.folded = revealPath(prefs.folded, active.group);
  }
  if (prefs.activeId && !tabs.includes(prefs.activeId)) tabs.push(prefs.activeId);
  prefs.tabs = tabs;

  // Archived documents keep their settings. A fresh set of examples can
  // reuse the same IDs, so discard orphaned settings even in an empty library.
  if (prefs.kanbans && typeof prefs.kanbans === "object")
    prefs.kanbans = Object.fromEntries(Object.entries(prefs.kanbans).filter(([id]) => remaining.has(id)));
  if (prefs.graph?.centerId || Array.isArray(prefs.graph?.pins)) {
    const graph = { ...prefs.graph };
    if (Array.isArray(graph.pins)) graph.pins = graph.pins.filter((pin) => remaining.has(pin?.id));
    if (graph.centerId && !remaining.has(graph.centerId)) delete graph.centerId;
    prefs.graph = graph;
  }

  return { data: { notes, prefs }, history: remainingHistory(history, prefs.activeId, visible), ids };
}
