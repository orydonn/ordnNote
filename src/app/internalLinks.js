import { nameKey, title } from "./model.js";

export function wikiLink(value) {
  const target = value.split("|", 1)[0].trim();
  return target ? { kind: "wiki", target } : null;
}

export function wikiBase(target) {
  return target.split("#", 1)[0].trim();
}

// Completion and graph connections use the same address. Keep unique titles
// portable, and qualify duplicates only when the path identifies one note.
export function* wikiTargets(notes, qualify = false) {
  const targets = [],
    names = new Map(),
    paths = new Map();
  for (const note of notes) {
    const name = title(note);
    const path = note.group ? note.group + "/" + name : name;
    const key = nameKey(name),
      pathKey = nameKey(path);
    names.set(key, (names.get(key) ?? 0) + 1);
    paths.set(pathKey, (paths.get(pathKey) ?? 0) + 1);
    targets.push({ note, name, path, key, pathKey });
  }
  for (const { note, name, path, key, pathKey } of targets) {
    const address = qualify || names.get(key) > 1 ? path : name;
    // An exact title can itself look like a qualified path.
    const ambiguous = address !== name && (paths.get(pathKey) > 1 || names.has(pathKey));
    yield { note, name, address, pathKey, ambiguous };
  }
}

// A label can contain a URL of its own. Only the URL after "](" is
// the destination of an inline Markdown link.
export function inlineDestination(node) {
  const [, end, open] = node.getChildren("LinkMark");
  const url = open?.nextSibling;
  return url?.name === "URL" ? { end, url } : null;
}

// Keep the source folder unbound until lookup. Moving a note or hiding a
// destination must not require reparsing its Markdown.
export function markdownLink(value) {
  const url = value.startsWith("<") && value.endsWith(">") ? value.slice(1, -1) : value;
  const path = url.split("#", 1)[0];
  if (!path || path.includes("?") || /%2f/i.test(path)) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(path.replace(/\\([()])/g, "$1"));
  } catch {
    return null;
  }
  if (/^(?:\/|[a-z][\w+.-]*:)|[\\\x00-\x1f]/i.test(decoded)) return null;
  const parts = decoded.split("/");
  const file = parts.pop();
  if (!/^.+\.md$/i.test(file) || parts.includes("")) return null;
  return { kind: "markdown", folders: parts, target: file.slice(0, -3) };
}

function relativeGroup(group, parts) {
  if (!parts.length) return group;
  const folders = group.split("/");
  for (const part of parts) {
    if (!part) return;
    if (part === ".") continue;
    if (part === "..") {
      if (!folders.length) return; // Cannot leave the workspace and re-enter it.
      folders.pop();
    } else folders.push(nameKey(part));
  }
  if (folders.length) return folders.join("/");
}

// Build once per visible collection, never scan the notes for each link.
export function createLinkResolver(notes, getName = title) {
  const byTitle = new Map(),
    byPath = new Map(),
    origins = new Map();
  for (const note of notes) {
    const key = nameKey(getName(note));
    const folder = nameKey(note.group);
    const path = folder + "/" + key;
    origins.set(note, { folder, key, path });
    if (!byTitle.has(key)) byTitle.set(key, new Map());
    const matches = byTitle.get(key);
    if (!matches.has(folder)) matches.set(folder, note);
    if (!byPath.has(path)) byPath.set(path, note);
  }

  return (source, link) => {
    const { folder, key: own, path } = origins.get(source);
    // A reference to the source itself stays local even for duplicate paths.
    const inFolder = (group, key) =>
      group === folder && key === own ? source : byTitle.get(key)?.get(group);
    if (link.kind === "markdown") {
      return inFolder(relativeGroup(folder, link.folders), nameKey(link.target));
    }

    // A literal title such as "C#" or "A/B" wins over section/path syntax.
    // Keep local title lookup separate: a child folder must not shadow a
    // workspace-qualified path when both start with the same segment.
    const lookup = (key) => {
      const matches = byTitle.get(key);
      if (matches) return inFolder(folder, key) ?? matches.values().next().value;
      if (key.startsWith("./") || key.startsWith("../")) {
        const parts = key.split("/");
        const name = parts.pop();
        return inFolder(relativeGroup(folder, parts), name);
      }
      return key === path ? source : byPath.get(key);
    };
    const key = nameKey(link.target);
    const exact = lookup(key);
    if (exact) return exact;
    const withExtension = (base) =>
      (base !== key ? lookup(base) : undefined) ??
      (base.endsWith(".md") ? lookup(base.slice(0, -3)) : undefined);
    // A folder may contain '#'. Try the section after the filename before
    // treating a slash in a section title as part of the path.
    const slash = key.lastIndexOf("/");
    const hash = key.indexOf("#");
    if (hash >= 0 && hash < slash) {
      const section = key.indexOf("#", slash + 1);
      const found = withExtension(section < 0 ? key : key.slice(0, section).trimEnd());
      if (found) return found;
    }
    return withExtension(wikiBase(key));
  };
}
