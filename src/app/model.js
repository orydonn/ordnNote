import { seed, folders } from "../desktop/data.js";
export const defaults = {
  source: false,
  numbers: true,
  size: 17,
  sidebar: true,
  folded: [],
  groups: [],
  archived: [],
  tabs: [],
  activeId: null,
};
export const doingSuffix = /[ \t]<!-- ordn:doing -->(?=[ \t]*$)/;
const statusComments = new RegExp(doingSuffix.source, "gm");
export const withoutTaskStatus = (text) => text.replace(statusComments, "");

export function title(note) {
  return (
    note.text
      .trimStart()
      .split("\n", 1)[0]
      .replace(doingSuffix, "")
      .replace(/^#{1,6}(?:\s+|$)/, "")
      .replace(/[ \t]+#+[ \t]*$/, "")
      .trim() || "Без названия"
  );
}
export function titleEdit(text, name) {
  // A plain first line can be part of a paragraph. Keep it when adding a title.
  const heading = /^((?:[ \t]*\r?\n)* {0,3}#{1,6})(?:[ \t]+[^\r\n]*|(?=\r?\n|$))/.exec(text);
  if (heading) return { from: heading[1].length, to: heading[0].length, insert: " " + name };
  return { from: 0, to: 0, insert: "# " + name + "\n\n" };
}
export function withTitle(text, name) {
  const { from, to, insert } = titleEdit(text, name);
  return text.slice(0, from) + insert + text.slice(to);
}

export const nameKey = (name) => name.normalize("NFC").toLowerCase();
export function validGroup(name) {
  return (
    typeof name === "string" &&
    name.trim().length > 0 &&
    !/^[.]|[\\/:\x00-\x1f]/.test(name) &&
    name.isWellFormed() &&
    new TextEncoder().encode(name).length <= 220
  );
}

// Folder identities are full, case-preserving paths. A slash is never a
// valid part of a single name, so similarly named siblings stay distinct.
export const validGroupPath = (path) => typeof path === "string" && path.split("/").every(validGroup);
export const inGroup = (path, ancestor) => path === ancestor || path.startsWith(ancestor + "/");
export const groupName = (path) => path.slice(path.lastIndexOf("/") + 1);
export const parentGroup = (path) => path.substring(0, path.lastIndexOf("/"));
export const joinGroup = (parent, name) => (parent ? parent + "/" + name : name);

export function groupChain(path) {
  const chain = [];
  for (let i = path.indexOf("/"); i >= 0; i = path.indexOf("/", i + 1)) chain.push(path.slice(0, i));
  chain.push(path);
  return chain;
}

export function exampleWorkspace() {
  const now = Date.now();
  const notes = seed.map((p) => {
    const heading = "# " + p.title + "\n" + p.tags.map((t) => "#" + t).join(" ");
    const links = p.links.map((id) => "[[" + seed[id].title + "]]").join("  ");
    let body = p.body.replace(/\n## /g, "\n\n## ").replace(/\n> /g, "\n\n> ");
    if ([1, 4, 5, 10].includes(p.id)) body = body.replace(/^- \[ \] .+$/m, "$& <!-- ordn:doing -->");
    if (p.id === 3)
      body +=
        "\n\n## Как складываются волны\nДва сигнала $y_1 = \\sin(x)$ и $y_2 = \\sin(2x)$ дают такую картину.\n\n```plot\nsin(x)\nsin(2x)\nsin(x) + sin(2x)\n```\n";
    return {
      id: "n" + p.id,
      group: folders[p.group],
      text: heading + "\n" + links + "\n\n" + body,
      star: p.star && p.id !== 0,
      updated: now - [0, 36, 980, 2400, 68, 1240, 3010, 4500, 5620, 6100, 7520, 8500, 9520][p.id] * 60000,
    };
  });
  return {
    notes,
    prefs: {
      ...defaults,
      groups: folders,
      folded: folders.slice(2),
      tabs: ["n0", "n2", "n4"],
      activeId: "n0",
    },
  };
}

const unique = (list) => (Array.isArray(list) ? [...new Set(list)] : []);
export function normalizeWorkspace({ notes, prefs: values }) {
  const prefs = { ...defaults, ...values };
  const visible = new Set(notes.map((n) => n.id));
  prefs.archived = unique(prefs.archived).filter((id) => visible.delete(id));
  const paths = new Set([...unique(prefs.groups).filter(validGroupPath), ...notes.map((n) => n.group)]);
  prefs.groups = [...new Set([...paths].flatMap(groupChain))];
  prefs.folded = unique(prefs.folded).filter((f) => prefs.groups.includes(f));
  if (!Number.isInteger(prefs.size) || prefs.size < 13 || prefs.size > 24) prefs.size = defaults.size;
  prefs.tabs = unique(prefs.tabs).filter((id) => visible.has(id));
  if (!visible.has(prefs.activeId)) prefs.activeId = prefs.tabs[0] ?? visible.values().next().value ?? null;
  if (prefs.activeId && !prefs.tabs.includes(prefs.activeId)) prefs.tabs.push(prefs.activeId);
  return { prefs, notes };
}
export function initialWorkspace() {
  if (!window.ordn) return exampleWorkspace();
  const result = window.ordn.load();
  if (result?.error) throw new Error(result.error);
  return normalizeWorkspace(result);
}
