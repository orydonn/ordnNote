import { nameKey, title } from "./model.js";

export function wikiLink(value) {
  const target = value.split("|", 1)[0].trim();
  return target ? { kind: "wiki", target } : null;
}

export function wikiBase(target) {
  return target.split("#", 1)[0].trim();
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
  if (!/^.+\.md$/i.test(file)) return null;

  // The workspace has one folder level. null denotes the source folder.
  const folders = [null];
  for (const part of parts) {
    if (part === ".") continue;
    if (part === "..") {
      if (!folders.length) return null;
      folders.pop();
    } else if (part) folders.push(part);
    else return null;
  }
  if (folders.length !== 1) return null;
  return { kind: "markdown", group: folders[0], target: file.slice(0, -3) };
}

// Build once per visible collection, never scan the notes for each link.
export function createLinkResolver(notes, getName = title) {
  const byTitle = new Map(),
    byPath = new Map(),
    origins = new Map();
  for (const note of notes) {
    const key = nameKey(getName(note));
    const folder = nameKey(note.group) + "/";
    const path = folder + key;
    origins.set(note, { folder, path });
    if (!byTitle.has(key)) byTitle.set(key, note);
    if (!byPath.has(path)) byPath.set(path, note);
  }

  return (source, link) => {
    const { folder, path: own } = origins.get(source);
    // A reference to the source itself stays local even for duplicate paths.
    const atPath = (path) => (path === own ? source : byPath.get(path));
    if (link.kind === "markdown") {
      const base = link.group === null ? folder : nameKey(link.group) + "/";
      return atPath(base + nameKey(link.target));
    }

    // A literal title such as "C#" or "A/B" wins over section/path syntax.
    // Prefer a local duplicate, then the first visible match in workspace order.
    const lookup = (key) => atPath(folder + key) ?? byTitle.get(key) ?? atPath(key);
    const key = nameKey(link.target);
    const base = wikiBase(key);
    return (
      lookup(key) ??
      (base !== key ? lookup(base) : undefined) ??
      (base.endsWith(".md") ? lookup(base.slice(0, -3)) : undefined)
    );
  };
}
