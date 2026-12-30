import { useEffect, useEffectEvent, useState } from "react";
import { isolateHistory } from "@codemirror/commands";
import { runAgentOperation } from "./agentOperations.js";
import { changedSpan, patchSince } from "./changes.js";
import { revealPath } from "./folders.js";
import { groupChain, inGroup, title } from "./model.js";

const fail = (code, message) => {
  throw Object.assign(new Error(message), { code });
};
const normalize = (text) => text.replace(/\r\n?/g, "\n");

export function prefsAfterCreate(prefs, note) {
  const groups = [...new Set([...prefs.groups, ...groupChain(note.group)])];
  if (prefs.activeId) return { ...prefs, groups };
  return {
    ...prefs,
    groups,
    activeId: note.id,
    tabs: [note.id],
    folded: revealPath(prefs.folded, note.group),
  };
}

// Requests and keyboard events are serialized in this renderer. Always compare
// against the most recent keystroke, even before React's next frame or autosave.
export function useAgents({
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
}) {
  const [activity, setActivity] = useState([]);
  function commit(note, previous) {
    const current = latest.current;
    const { prefs, notes } = current;
    if (
      removing.current ||
      dialog?.type === "remove" ||
      dialog?.type === "rename" ||
      document.querySelector(".task-editor")
    )
      fail("BUSY", "Закончите редактирование в открытом диалоге и повторите запрос.");
    const view = previous && !note.kind && prefs.activeId === note.id ? editor.current : null;
    if (view && (view.composing || view.state.doc.toString() !== normalize(previous.text)))
      fail("CONFLICT", "В редакторе есть более свежие правки. Прочитайте заметку заново.");
    const first = !prefs.activeId;
    const next = {
      notes: previous ? notes.map((n) => (n === previous ? note : n)) : [note, ...notes],
      prefs: previous ? prefs : prefsAfterCreate(prefs, note),
    };
    // Persist pending user changes and the new operation together, using the
    // vault's existing conflict checks. Failed writes never enter the editor.
    const response = window.ordn.patch(patchSince(acknowledged.current, next));
    if (!response?.ok) fail("SAVE_FAILED", "Не удалось сохранить заметку. Проверьте конфликты в ordnNote.");
    clearTimeout(pending.current);
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    latest.current = acknowledged.current = next;
    if (first) remember({ stack: [note.id], pos: 0 });
    setData(next);
    setError("");
    setSaving(false);
    if (view) {
      const before = view.state.doc.toString(),
        after = normalize(note.text);
      if (before !== after)
        view.dispatch({
          changes: changedSpan(before, after),
          annotations: isolateHistory.of("full"),
          userEvent: "input.agent",
        });
    }
  }

  const handle = useEffectEvent(({ tool: name, args }, { access, project }) => {
    try {
      const current = latest.current;
      const prefs = { ...current.prefs, agentAccess: access, agentProject: project };
      if (removing.current) fail("BUSY", "Дождитесь завершения удаления.");
      const view = editor.current;
      let selection = null;
      if (name === "get_selection" && !tool && view) {
        const { from, to } = view.state.selection.main;
        if (from !== to) selection = { from, to, text: view.state.sliceDoc(from, to) };
      }
      const { result, note } = runAgentOperation(
        { notes: current.notes, prefs },
        { tool: name, args },
        selection,
      );
      if (note) {
        if (access !== "write" || (project && !inGroup(note.group, project)))
          fail("FORBIDDEN", "Нет доступа к записи в эту папку.");
        const previous = current.notes.find((n) => n.id === note.id);
        commit(note, previous);
        const entry = { id: note.id, name: title(note), action: name, at: Date.now(), note, previous };
        setActivity((log) => [entry, ...log].slice(0, 12));
      }
      return { result };
    } catch (error) {
      return {
        error: error.code
          ? { code: error.code, message: error.message }
          : { code: "INTERNAL", message: "Ошибка обработки запроса к заметкам." },
      };
    }
  });

  useEffect(() => window.ordn?.onAgentRequest?.(handle), []);
  function undoAgent(entry) {
    const current = latest.current;
    if (!entry.previous || !current.notes.includes(entry.note) || current.prefs.archived.includes(entry.id))
      fail("CONFLICT", "Заметка изменилась после этой правки.");
    const restored = { ...entry.previous, updated: Math.max(Date.now(), entry.note.updated + 1) };
    commit(restored, entry.note);
    setActivity((log) =>
      log.map((item) => (item === entry ? { ...item, undone: true, previous: null } : item)),
    );
  }
  return {
    activity,
    undoAgent,
    forgetAgentNotes: (ids) => setActivity((log) => log.filter((item) => !ids.includes(item.id))),
  };
}
