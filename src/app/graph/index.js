import { createLinkResolver, wikiTargets } from "../internalLinks.js";
import { nameKey } from "../model.js";
import { indexNote } from "../noteIndex.js";

// A dropped card is an explicit link by immutable document ID. A broken
// external drawing must not prevent the rest of the library from opening.
const parsedCards = new WeakMap();
function cardTargets(note) {
  if (note.kind !== "canvas" || !note.drawing?.includes("ordnnote://note/")) return [];
  const previous = parsedCards.get(note);
  if (previous?.source === note.drawing) return previous.ids;
  const ids = new Set();
  try {
    for (const element of JSON.parse(note.drawing).elements) {
      const id = typeof element?.link === "string" && element.link.match(/^ordnnote:\/\/note\/([^/]+)$/)?.[1];
      if (id && !element.isDeleted) ids.add(id);
    }
  } catch {
    ids.clear();
  }
  parsedCards.set(note, { source: note.drawing, ids });
  return ids;
}

export function buildGraph(notes) {
  const byId = new Map(),
    groups = new Map();
  for (const { note, name, address, pathKey, ambiguous } of wikiTargets(notes)) {
    const { id, group } = note;
    if (!groups.has(group)) groups.set(group, groups.size);
    byId.set(id, {
      id,
      name,
      label: address,
      ambiguous,
      group,
      color: groups.get(group),
      search: pathKey,
      incoming: new Set(),
      outgoing: new Set(),
      neighbors: new Set(),
    });
  }
  const resolve = createLinkResolver(byId.values(), (node) => node.name);
  for (const note of notes) {
    const from = byId.get(note.id);
    function connect(to) {
      if (!to || to === from) return;
      from.outgoing.add(to.id);
      to.incoming.add(from.id);
      from.neighbors.add(to.id);
      to.neighbors.add(from.id);
    }
    for (const link of indexNote(note).links) connect(resolve(from, link));
    for (const id of cardTargets(note)) connect(byId.get(id));
  }
  // Opposite links share a stroke. Keep the two directions for traversal.
  const nodes = [...byId.values()],
    edges = [];
  for (const from of nodes) {
    for (const id of from.outgoing) {
      const both = from.incoming.has(id);
      if (!both || from.id < id) edges.push({ from: from.id, to: id, both });
    }
  }
  return { nodes, byId, edges };
}

export function findNodes(graph, query) {
  const words = nameKey(query).trim().split(/\s+/);
  return graph.nodes.filter((node) => words.every((word) => node.search.includes(word)));
}
