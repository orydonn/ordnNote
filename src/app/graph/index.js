import { createLinkResolver } from "../internalLinks.js";
import { nameKey, title } from "../model.js";
import { indexNote } from "../noteIndex.js";

export function buildGraph(notes) {
  const byId = new Map(),
    groups = new Map();
  for (const note of notes) {
    const { id, group } = note;
    const name = title(note),
      key = nameKey(name);
    if (!groups.has(group)) groups.set(group, groups.size);
    byId.set(id, {
      id,
      name,
      group,
      color: groups.get(group),
      search: key + "\n" + nameKey(group),
      incoming: new Set(),
      outgoing: new Set(),
      neighbors: new Set(),
    });
  }
  const resolve = createLinkResolver(byId.values(), (node) => node.name);
  for (const note of notes) {
    const from = byId.get(note.id);
    for (const link of indexNote(note).links) {
      const to = resolve(from, link);
      if (!to || to === from) continue;
      from.outgoing.add(to.id);
      to.incoming.add(from.id);
      from.neighbors.add(to.id);
      to.neighbors.add(from.id);
    }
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
