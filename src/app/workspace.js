import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import {
  exampleWorkspace,
  inGroup,
  joinGroup,
  nameKey,
  parentGroup,
  title,
  titleEdit,
  withTitle,
} from "./model";
import { moveDestination, planFolder, revealPath } from "./folders";
import { createLinkResolver, wikiBase } from "./internalLinks";

import { documentFields, projectTasksText } from "./documents";
import { rewriteTask } from "./tasks/markdown";
import { planRemoval } from "./removal";
import { prepareIndex } from "./noteIndex";
import { syntaxTree } from "@codemirror/language";
import { isolateHistory } from "@codemirror/commands";
import { patchSince, changedSpan } from "./changes";
import { plotMarkdown } from "./plotBlock";
import { useAgents } from "./useAgents";

const keyCommands = {
  KeyK: "find",
  KeyN: "new",
  KeyS: "save",
  KeyE: "source",
  KeyW: "closeTab",
  Backslash: "sidebar",
  BracketLeft: "back",
  BracketRight: "forward",
};
const startHistory = (id) => ({ stack: id ? [id] : [], pos: id ? 0 : -1 });
const addGroup = (groups, group) => (groups.includes(group) ? groups : [...groups, group]);

export function useWorkspace(initial, startTool = null) {
  const [data, setData] = useState(initial);
  useEffect(() => prepareIndex(initial.notes), [initial]);
  const latest = useRef(initial),
    pending = useRef(0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(!!window.ordn);
  const [dialog, open] = useState(null);
  const removing = useRef(false);
  const [plotOrigin, setPlotOrigin] = useState(null);
  const [tool, setTool] = useState(startTool);
  const acknowledged = useRef(initial);
  const [history, remember] = useState(() => startHistory(initial.prefs.activeId));
  const frame = useRef(0);
  const viewports = useRef(new Map());
  const editor = useRef(),
    pendingFocus = useRef(null);
  const revealFolder = useRef(null);
  const { prefs } = data;
  // Archive membership lives in the index. Keep every Markdown file in the save snapshot.
  const archived = useMemo(() => new Set(prefs.archived), [prefs.archived]);
  const notes = useMemo(() => data.notes.filter((n) => !archived.has(n.id)), [data.notes, archived]);
  // Reuse the lookup across visits, but build it only on a click, never while typing.
  const resolveLink = useMemo(() => {
    let resolve;
    return (source, link) => {
      resolve ??= createLinkResolver(notes);
      return resolve(source, link);
    };
  }, [notes]);
  const byId = useMemo(() => new Map(data.notes.map((n) => [n.id, n])), [data.notes]);
  const lookup = (id) => byId.get(id);
  const note = lookup(prefs.activeId);
  const agents = useAgents({
    latest,
    acknowledged,
    editor,
    pending,
    frame,
    removing,
    tool,
    dialog,
    setData,
    setSaving,
    setError,
    remember,
  });
  function update({ notes = latest.current.notes, prefs }, typing = false) {
    latest.current = { notes, prefs: prefs ? { ...latest.current.prefs, ...prefs } : latest.current.prefs };
    // Keep the save snapshot current even between frames. CodeMirror updates
    // immediately, but the sidebar and status only need one redraw per frame.
    if (window.ordn) {
      clearTimeout(pending.current);
      pending.current = setTimeout(save, 400);
    }
    const render = () => {
      frame.current = 0;
      setData(latest.current);
      if (window.ordn) setSaving(true);
    };
    if (!typing) {
      cancelAnimationFrame(frame.current);
      render();
    } else if (!frame.current) frame.current = requestAnimationFrame(render);
  }
  function prefsChange(fields) {
    update({ prefs: fields });
  }
  function save() {
    clearTimeout(pending.current);
    if (frame.current) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      setData(latest.current);
    }
    return persist(latest.current);
  }
  function persist(current) {
    if (!window.ordn) return true;
    try {
      const result = window.ordn.patch
        ? window.ordn.patch(patchSince(acknowledged.current, current))
        : window.ordn.save(current);
      if (!result?.ok) throw new Error(result?.error || "Не удалось записать файл");
      acknowledged.current = current;
      setError("");
      setSaving(false);
      return true;
    } catch (err) {
      setError(err.message);
      setSaving(false);
      return false;
    }
  }
  useEffect(() => {
    if (!window.ordn) return;
    setSaving(false);
    const flush = (e) => {
      if (latest.current !== acknowledged.current && !save()) {
        e.preventDefault();
        e.returnValue = false;
      }
    };
    window.addEventListener("beforeunload", flush);
    return () => {
      clearTimeout(pending.current);
      cancelAnimationFrame(frame.current);
      window.removeEventListener("beforeunload", flush);
    };
  }, []);
  function examples() {
    if (latest.current.notes.length) return;
    const sample = exampleWorkspace();
    remember(startHistory(sample.prefs.activeId));
    update({
      notes: sample.notes,
      prefs: {
        ...sample.prefs,
        groups: [...new Set([...prefs.groups, ...sample.prefs.groups])],
        numbers: prefs.numbers,
        size: prefs.size,
        source: prefs.source,
      },
    });
  }
  function change(id, text, typing = true) {
    update(
      {
        notes: latest.current.notes.map((n) =>
          n.id === id ? { ...n, text, updated: Math.max(n.updated ?? 0, Date.now()) } : n,
        ),
      },
      typing,
    );
  }
  function star(id) {
    update({ notes: latest.current.notes.map((n) => (n.id === id ? { ...n, star: !n.star } : n)) });
    open(null);
  }
  function go(id, options = {}) {
    const next = options.notes ?? latest.current.notes;
    const target = next.find((n) => n.id === id);
    if (!target || (archived.has(id) && !options.restore)) return;
    pendingFocus.current = !target.kind && options.anchor != null ? { id, anchor: options.anchor } : null;
    showTool(null);
    if (options.pos !== undefined) remember({ ...history, pos: options.pos });
    else if (id !== prefs.activeId)
      remember({
        stack: [...history.stack.slice(0, history.pos + 1), id].slice(-150),
        pos: Math.min(history.pos + 1, 149),
      });
    const tabs = options.tabs ?? prefs.tabs;
    update({
      notes: next,
      prefs: {
        activeId: id,
        tabs: tabs.includes(id) ? tabs : [...tabs, id],
        folded: revealPath(prefs.folded, target.group),
        groups: addGroup(prefs.groups, target.group),
        archived: options.restore ? prefs.archived.filter((key) => key !== id) : prefs.archived,
      },
    });
  }
  function travel(dir) {
    const pos = history.pos + dir;
    go(history.stack[pos], { pos });
  }
  function closeTab(id) {
    if (prefs.tabs.length <= 1) {
      if (window.ordn) window.close();
      return;
    }
    const tabs = prefs.tabs.filter((t) => t !== id);
    if (id === prefs.activeId) go(tabs[prefs.tabs.indexOf(id)] ?? tabs.at(-1), { tabs });
    else prefsChange({ tabs });
  }
  function insert(text, group, keepTool = false, fields = {}) {
    const id = crypto.randomUUID();
    const next = { id, group, text, ...fields, star: false, updated: Date.now() };
    const all = [next, ...latest.current.notes];
    if (keepTool) {
      const current = latest.current.prefs;
      update({
        notes: all,
        prefs: {
          groups: addGroup(current.groups, group),
          activeId: current.activeId ?? id,
          tabs: current.activeId ? current.tabs : [id],
        },
      });
      if (!current.activeId) remember(startHistory(id));
    } else {
      go(id, { notes: all, anchor: text.length });
    }
    return id;
  }
  function create(name = "", group = note?.group ?? prefs.groups[0] ?? "Заметки") {
    insert(name ? "# " + name + "\n\n" : "", group);
  }
  function createDocument(kind, group = note?.group ?? prefs.groups[0] ?? "Заметки") {
    if (kind === "project-tasks") {
      const id = insert(projectTasksText(latest.current.notes, group), group);
      pendingFocus.current = null;
      if (prefs.source) prefsChange({ source: false });
      return id;
    }
    const { text, ...fields } = documentFields(kind, latest.current.notes);
    return insert(text, group, false, fields);
  }
  function toggleProjectTask(task) {
    // The marker offsets only apply to the exact version displayed in the overview.
    const current = latest.current;
    if (!current.notes.includes(task.note) || current.prefs.archived.includes(task.note.id)) return;
    const status = task.status === "done" ? "todo" : "done";
    change(task.note.id, rewriteTask(task, { status }), false);
  }
  function changeDrawing(id, drawing) {
    update(
      {
        notes: latest.current.notes.map((n) =>
          n.id === id && n.kind === "canvas" ? { ...n, drawing, updated: Date.now() } : n,
        ),
      },
      true,
    );
  }
  function duplicate(id) {
    const current = latest.current.notes.find((n) => n.id === id);
    const names = new Set(latest.current.notes.map((n) => nameKey(title(n))));
    const base = title(current);
    let name = base + " (копия)";
    for (let i = 2; names.has(nameKey(name)); i++) name = base + " (копия " + i + ")";
    insert(withTitle(current.text, name), current.group, false, {
      ...(current.kind && { kind: current.kind }),
      ...(current.kind === "canvas" && { drawing: current.drawing }),
    });
  }
  function rename(id, name) {
    hide();
    if (id !== prefs.activeId || !editor.current) {
      const current = latest.current.notes.find((n) => n.id === id);
      change(id, withTitle(current.text, name));
      return;
    }
    // Update the live document through CodeMirror so the rename can be undone.
    const view = editor.current;
    const changes = titleEdit(view.state.doc.toString(), name);
    view.dispatch({ changes, userEvent: "input.rename" });
  }
  // Commit a structural change before displaying it. If the destination is
  // unsafe or occupied on disk the user can still work in the original tree.
  function applyFolderChange(next, reveal) {
    if (!next || removing.current) return;
    if (persist(next)) {
      clearTimeout(pending.current);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      latest.current = next;
      revealFolder.current = reveal;
      setData(next);
    }
    hide();
  }
  function move(id, group, newFolder = false) {
    const current = latest.current;
    const base = newFolder ? planFolder(current, null, group) : current;
    if (!base?.prefs.groups.includes(group) || !notes.some((n) => n.id === id)) return;
    applyFolderChange(
      {
        notes: base.notes.map((n) => (n.id === id ? { ...n, group } : n)),
        prefs: { ...base.prefs, folded: revealPath(base.prefs.folded, group) },
      },
      group,
    );
  }
  function createSubfolder(parent, name) {
    const path = joinGroup(parent, name);
    applyFolderChange(planFolder(latest.current, null, path), path);
  }
  function renameGroup(group, name) {
    const path = joinGroup(parentGroup(group), name);
    applyFolderChange(planFolder(latest.current, group, path), path);
  }
  function moveGroup(group, parent) {
    const path = moveDestination(latest.current.prefs.groups, group, parent);
    if (path) applyFolderChange(planFolder(latest.current, group, path), path);
  }
  function archive(id) {
    const tabs = prefs.tabs.filter((t) => t !== id);
    const wasActive = id === prefs.activeId;
    const fallback =
      tabs[prefs.tabs.indexOf(id)] ?? tabs.at(-1) ?? notes.find((n) => n.id !== id)?.id ?? null;
    const activeId = wasActive ? fallback : prefs.activeId;
    if (!tabs.length && activeId) tabs.push(activeId);
    const before = history.stack.slice(0, history.pos).filter((t) => t !== id);
    const after = history.stack.slice(history.pos + 1).filter((t) => t !== id);
    if (before.at(-1) === activeId) before.pop();
    if (after[0] === activeId) after.shift();
    remember(activeId ? { stack: [...before, activeId, ...after], pos: before.length } : startHistory(null));
    prefsChange({
      archived: [id, ...prefs.archived],
      activeId,
      tabs,
      folded: wasActive && activeId ? revealPath(prefs.folded, lookup(activeId).group) : prefs.folded,
    });
    hide();
  }
  function askRemoval(target) {
    const ids = latest.current.notes
      .filter((n) => (target.id ? n.id === target.id : inGroup(n.group, target.group)))
      .map((n) => n.id);
    open({ type: "remove", target, ids, archivedCount: ids.filter((id) => archived.has(id)).length });
  }
  async function remove(permanent) {
    if (removing.current || dialog?.type !== "remove") return;
    const { target, ids } = dialog;
    removing.current = true;
    try {
      // Flush the most recent keystrokes, including a newly created document,
      // before sending an explicit deletion request for the confirmed IDs.
      if (!save()) throw new Error("Сначала нужно сохранить последние изменения.");
      const next = planRemoval(latest.current, history, target);
      if (ids.length !== next.ids.length || ids.some((id, i) => id !== next.ids[i]))
        throw new Error("Состав проекта изменился. Откройте меню заново.");
      if (window.ordn) {
        open({ ...dialog, busy: true, error: null });
        const result = await window.ordn.remove({ target, ids, prefs: next.data.prefs, permanent });
        if (!result?.ok) throw new Error(result?.error || "Не удалось удалить файлы.");
      }
      for (const id of ids) viewports.current.delete(id);
      agents.forgetAgentNotes(ids);
      if (ids.includes(plotOrigin?.id)) setPlotOrigin(null);
      if (!next.data.prefs.activeId) setTool(null);
      acknowledged.current = latest.current = next.data;
      remember(next.history);
      setData(next.data);
      open(null);
    } catch (error) {
      open({ ...dialog, busy: false, error: error.message });
    } finally {
      removing.current = false;
    }
  }
  function visit(link) {
    const current = latest.current;
    const { activeId } = current.prefs;
    let source = lookup(activeId),
      resolve = resolveLink;
    // CodeMirror can have pending edits before the next animation frame.
    if (current.notes !== data.notes) {
      const visible = current.notes.filter((n) => !archived.has(n.id));
      source = visible.find((n) => n.id === activeId);
      resolve = createLinkResolver(visible);
    }
    if (!source || archived.has(source.id)) return false;
    const found = resolve(source, link);
    if (found === source) return false;
    if (found) go(found.id);
    else {
      const target = link.kind === "wiki" && wikiBase(link.target);
      if (!target) return false;
      open({ type: "newLink", target });
    }
    return true;
  }
  function hide() {
    if (removing.current) return;
    open(null);
    if (!tool) editor.current?.focus();
  }
  function command(run) {
    hide();
    if (editor.current) run(editor.current);
  }
  function showTool(name, origin = null) {
    open(null);
    setPlotOrigin(origin);
    setTool(name);
  }
  function editNote(id, text) {
    const view = editor.current;
    if (id === latest.current.prefs.activeId && view) {
      const before = view.state.doc.toString();
      const next = text.replace(/\r\n?/g, "\n");
      if (before !== next)
        view.dispatch({
          changes: changedSpan(before, next),
          annotations: isolateHistory.of("full"),
          userEvent: "input.task",
        });
    } else change(id, text);
  }
  function addNote(text) {
    return insert(text, note?.group ?? prefs.groups[0] ?? "Заметки", true);
  }
  function openPlots(expressions, origin) {
    if (expressions?.length)
      prefsChange({ plots: { expressions: expressions.map((text) => ({ id: crypto.randomUUID(), text })) } });
    showTool("plots", origin && { ...origin, id: note.id });
  }
  function insertPlot(expressions) {
    const block = plotMarkdown(expressions);
    const view = editor.current;
    if (!view) return insert("# График функции\n\n" + block + "\n", prefs.groups[0] ?? "Заметки");
    const { doc, selection } = view.state;
    const replacing =
      plotOrigin &&
      plotOrigin.id === note.id &&
      view.state.sliceDoc(plotOrigin.from, plotOrigin.to) === plotOrigin.raw;
    let pos = selection.main.to;
    for (let n = syntaxTree(view.state).resolveInner(pos, -1); n; n = n.parent) {
      if (n.name === "BlockMath" || n.name === "FencedCode") pos = n.to;
    }
    const line = doc.lineAt(pos);
    const from = replacing ? plotOrigin.from : line.to;
    const to = replacing ? plotOrigin.to : line.to;
    const text = replacing
      ? block + (to === doc.length ? "\n" : "")
      : (line.length ? "\n\n" : "") + block + "\n";
    view.dispatch({
      changes: { from, to, insert: text },
      selection: { anchor: from + text.length + (replacing && to < doc.length ? 1 : 0) },
      annotations: isolateHistory.of("full"),
      userEvent: "input.graph",
    });
    showTool(null);
    requestAnimationFrame(() => {
      if (editor.current !== view) return;
      view.focus();
      view.dispatch({ scrollIntoView: true });
    });
  }
  const toggleSource = () => {
    if (note?.kind) return;
    setTool(null);
    prefsChange({ source: !prefs.source });
    hide();
  };
  const toggleSide = () => prefsChange({ sidebar: !prefs.sidebar });
  const runCommand = useEffectEvent((name) => {
    if (dialog?.type === "remove") return;
    const actions = {
      find: () => (dialog?.type === "find" ? hide() : open({ type: "find" })),
      new: () => create(),
      choose: () => open({ type: "new" }),
      canvas: () => createDocument("canvas"),
      kanban: () => createDocument("kanban"),
      "project-tasks": () => createDocument("project-tasks"),
      folder: () => open({ type: "folder" }),
      save,
      source: toggleSource,
      closeTab: () => (tool ? showTool(null) : closeTab(prefs.activeId)),
      sidebar: toggleSide,
      back: () => travel(-1),
      forward: () => travel(1),
    };
    actions[name]?.();
  });
  const press = useEffectEvent((e) => {
    if (e.key === "Escape" && dialog) {
      e.preventDefault();
      hide();
      return;
    }
    if (!e.metaKey && !e.ctrlKey) return;
    if (dialog?.type === "remove") return;
    if (e.altKey || e.shiftKey) {
      if (e.code === "KeyN" && e.altKey !== e.shiftKey) {
        e.preventDefault();
        runCommand(e.shiftKey ? "folder" : "choose");
      }
      return;
    }
    if (/^Digit[1-5]$/.test(e.code)) {
      e.preventDefault();
      if (e.code === "Digit3") createDocument("canvas");
      else showTool([null, "graph", null, "tasks", "plots"][Number(e.code.at(-1)) - 1]);
      return;
    }
    const name = keyCommands[e.code];
    if (name) {
      e.preventDefault();
      runCommand(name);
    }
  });
  useEffect(() => {
    const unsubscribe = window.ordn?.onCommand?.(runCommand);
    window.addEventListener("keydown", press, true);
    return () => {
      unsubscribe?.();
      window.removeEventListener("keydown", press, true);
    };
  }, []);
  return {
    agents,
    tool,
    showTool,
    editNote,
    addNote,
    openPlots,
    insertPlot,
    plotOrigin,
    notes,
    prefs,
    note,
    lookup,
    history,
    travel,
    go,
    create,
    createDocument,
    toggleProjectTask,
    changeDrawing,
    viewports: viewports.current,
    star,
    closeTab,
    visit,
    change,
    editor,
    pendingFocus,
    command,
    dialog,
    open,
    hide,
    toggleSource,
    toggleSide,
    prefsChange,
    save,
    error,
    saving,
    examples,
    move,
    moveGroup,
    createSubfolder,
    revealFolder,
    archive,
    askRemoval,
    remove,
    duplicate,
    rename,
    renameGroup,
  };
}
