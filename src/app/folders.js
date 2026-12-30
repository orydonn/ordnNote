import { groupName, inGroup, joinGroup, nameKey, parentGroup, validGroupPath } from "./model.js";

export const folderDragType = "application/x-ordnnote-folder";
export const revealPath = (folded, path) => folded.filter((f) => !inGroup(path, f));

export function folderConflict(groups, path, except) {
  const key = nameKey(path);
  return groups.some((g) => g !== except && nameKey(g) === key);
}

// The destination is a parent path. Only a folder can be dropped on the projects heading.
export function moveDestination(groups, source, parent) {
  if (
    !groups.includes(source) ||
    (parent && !groups.includes(parent)) ||
    parent === parentGroup(source) ||
    inGroup(parent, source)
  )
    return null;
  const path = joinGroup(parent, groupName(source));
  return folderConflict(groups, path) ? null : path;
}

// One patch moves the entire branch, including archived documents and empty folders.
// Preserve note identities and editor state outside it. A null source creates a folder.
export function planFolder({ notes, prefs }, source, path) {
  const parent = parentGroup(path);
  if (
    !validGroupPath(path) ||
    (parent && !prefs.groups.includes(parent)) ||
    folderConflict(prefs.groups, path, source) ||
    (source !== null && (!prefs.groups.includes(source) || inGroup(path, source)))
  )
    return null;

  const replace = (old) => (source !== null && inGroup(old, source) ? path + old.slice(source.length) : old);
  let groups;
  if (source === null) groups = [...prefs.groups, path];
  else if (parentGroup(source) === parent) groups = prefs.groups.map(replace);
  else {
    // Keep parent-before-child order across a restart, even if the destination
    // currently comes after the entire source branch in the sidebar.
    const branch = prefs.groups.filter((g) => inGroup(g, source));
    groups = [...prefs.groups.filter((g) => !inGroup(g, source)), ...branch.map(replace)];
  }
  const folded = revealPath(prefs.folded.map(replace), parent);
  return {
    prefs: { ...prefs, groups, folded },
    notes:
      source === null
        ? notes
        : notes.map((n) => {
            const group = replace(n.group);
            return group === n.group ? n : { ...n, group };
          }),
  };
}

function folderTree(groups) {
  const roots = [];
  const byGroup = new Map(groups.map((group) => [group, { group, children: [], items: [] }]));
  for (const node of byGroup.values()) {
    const parent = byGroup.get(parentGroup(node.group));
    (parent ? parent.children : roots).push(node);
  }
  return { roots, byGroup };
}

export function folderOptions(groups) {
  const paths = [];
  function collect(node) {
    paths.push(node.group);
    node.children.forEach(collect);
  }
  folderTree(groups).roots.forEach(collect);
  return paths;
}

// A single pass indexes the notes, then each folder is visited once. Heights match
// shell.css, including the 5px gap between top-level projects only.
export function layoutFolders(notes, { groups, folded, activeId }) {
  const pinned = [],
    collapsed = new Set(folded);
  const { roots, byGroup } = folderTree(groups);
  for (const n of notes) {
    if (n.star) pinned.push(n);
    byGroup.get(n.group)?.items.push(n);
  }
  let top = (pinned.length ? 45 + pinned.length * 32 : 0) + 45;
  let activeTop;
  function place(node, visible) {
    node.collapsed = collapsed.has(node.group);
    node.top = visible ? top : undefined;
    node.count = node.items.length;
    if (visible) top += 34;
    const expanded = visible && !node.collapsed;
    for (const child of node.children) {
      place(child, expanded);
      node.count += child.count;
    }
    node.itemsTop = top;
    if (expanded) {
      const index = node.items.findIndex((n) => n.id === activeId);
      if (index >= 0) activeTop = top + index * 32;
      top += node.items.length * 32;
    }
    node.height = visible ? top - node.top : 0;
  }
  for (const node of roots) {
    if (node !== roots[0]) top += 5;
    place(node, true);
  }
  return { pinned, roots, byGroup, activeTop, total: top };
}
