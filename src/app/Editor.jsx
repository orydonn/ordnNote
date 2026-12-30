import React, { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EditorState, Compartment } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, placeholder, ViewPlugin } from "@codemirror/view";
import { closeCompletion } from "@codemirror/autocomplete";
import { history, defaultKeymap, historyKeymap, indentWithTab } from "@codemirror/commands";
import { search, searchKeymap } from "@codemirror/search";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { clickedLink, extras, livePreview, sourceMode } from "./live";
import { formattingKeys } from "./commands";
import { wikiLinks } from "./wiki";
import { mathExtension, mathMarkdown } from "./math/math";
import { blockExtension, watchTaskHosts } from "./blocks";
import { ProjectTasks } from "./tasks/ProjectTasks";
import { indexNote } from "./noteIndex";

const mode = new Compartment(),
  gutter = new Compartment();

// Changing a CodeMirror theme invalidates its cached row heights even when
// the whole document fits in the editor and its outer size stays the same.
const layouts = new Map();
function editorLayout(source, size) {
  const key = `${source}-${size}`;
  if (!layouts.has(key)) {
    const theme = EditorView.theme({
      "&": { "--fs": size + "px", "--line-padding": source ? "1px" : "0px" },
    });
    layouts.set(key, [sourceMode.of(source), theme]);
  }
  return layouts.get(key);
}

// A gutter cell spans the entire wrapped paragraph. Center its number on the
// first visual row, including any top padding added by the Markdown style.
const measureNumbers = {
  read(view) {
    const rows = [];
    for (const cell of view.dom.querySelectorAll(".cm-lineNumbers .cm-gutterElement")) {
      if (cell.style.visibility === "hidden") continue;
      const { from } = view.state.doc.line(Number(cell.textContent));
      const { node } = view.domAtPos(from);
      const line = (node.nodeType === Node.TEXT_NODE ? node.parentElement : node).closest(".cm-line");
      if (!line) continue;
      const style = getComputedStyle(line);
      rows.push([cell, parseFloat(style.lineHeight) + 2 * parseFloat(style.paddingTop)]);
    }
    return rows;
  },
  write(rows) {
    for (const [cell, height] of rows) cell.style.lineHeight = height + "px";
  },
};
const numbered = [
  lineNumbers(),
  ViewPlugin.define((view) => ({ docViewUpdate: () => view.requestMeasure(measureNumbers) })),
];

const terms = {
  Completions: "Подсказки",
  Find: "Найти",
  Replace: "Заменить",
  next: "Далее",
  previous: "Назад",
  all: "Все",
  "match case": "Регистр",
  "by word": "Целиком",
  replace: "Заменить",
  "replace all": "Заменить все",
  close: "Закрыть",
  regexp: "Регулярное выражение",
};
const extensions = [
  EditorState.phrases.of(terms),
  EditorState.tabSize.of(2),
  EditorView.contentAttributes.of({
    "aria-label": "Текст заметки",
    "aria-multiline": "true",
    spellcheck: "false",
    autocapitalize: "off",
  }),
  EditorView.lineWrapping,
  placeholder("Начните писать…"),
  history(),
  search({ top: true }),
  markdown({
    base: markdownLanguage,
    extensions: [extras, mathMarkdown],
    addKeymap: false,
    completeHTMLTags: false,
  }),
  livePreview,
  mathExtension,
  keymap.of([...formattingKeys, ...historyKeymap, ...searchKeymap, indentWithTab, ...defaultKeymap]),
];
export function Editor({
  note,
  notes = [],
  source,
  numbers,
  size,
  handle,
  cache,
  change,
  visit,
  pendingFocus,
  openPlots,
}) {
  const mount = useRef(null),
    actions = useRef(null);
  const [taskHosts, setTaskHosts] = useState(null);
  actions.current = { change, visit, notes, openPlots };
  useLayoutEffect(() => {
    const prior = cache.current.get(note.id);
    cache.current.delete(note.id);
    const text = note.text.replace(/\r\n?/g, "\n");
    const body = text.indexOf("\n\n");
    // A rename or a link update may have changed the note while it was closed.
    const cached = prior?.state.doc.toString() === text ? prior.state : null;
    const state =
      cached ??
      EditorState.create({
        selection: { anchor: body < 0 || body > 256 ? 0 : body + 2 },
        doc: text,
        extensions: [
          wikiLinks(() => actions.current.notes),
          ...extensions,
          blockExtension((expressions, origin) => actions.current.openPlots(expressions, origin)),
          mode.of(editorLayout(source, size)),
          gutter.of(numbers ? numbered : []),
          EditorView.updateListener.of((update) => {
            // Agent transactions are already durable. Echoing one as typing
            // would invalidate its revision and create an extra autosave.
            if (update.docChanged && !update.transactions.some((tr) => tr.isUserEvent("input.agent")))
              actions.current.change(note.id, update.state.doc.toString());
          }),
          EditorView.domEventHandlers({
            mousedown(e, view) {
              if (e.button !== 0) return false;
              const link = clickedLink(e, view.state);
              if (link && actions.current.visit(link)) {
                e.preventDefault();
                return true;
              }
              const url = e.target.closest("[data-url]")?.dataset.url;
              if (url && (e.metaKey || e.ctrlKey) && /^https?:\/\//i.test(url) && window.ordn) {
                e.preventDefault();
                window.ordn.browse(url);
                return true;
              }
              return false;
            },
          }),
        ],
      });
    const view = new EditorView({ state, parent: mount.current });
    if (prior) view.scrollDOM.scrollTop = prior.scroll;
    handle.current = view;
    const hasOverview = watchTaskHosts(view, setTaskHosts);
    if (pendingFocus.current?.id === note.id) {
      const anchor = note.text.slice(0, pendingFocus.current.anchor).replace(/\r\n?/g, "\n").length;
      pendingFocus.current = null;
      view.dispatch({ selection: { anchor }, scrollIntoView: true });
      view.focus();
    } else if (prior) {
      view.focus();
      // The portal has no height until React commits the task list.
      if (hasOverview && prior.scroll) {
        requestAnimationFrame(() => {
          if (handle.current === view) view.scrollDOM.scrollTop = prior.scroll;
        });
      }
    }
    return () => {
      closeCompletion(view);
      cache.current.set(note.id, { state: view.state, scroll: view.scrollDOM.scrollTop });
      if (cache.current.size > 30) cache.current.delete(cache.current.keys().next().value);
      handle.current = null;
      view.destroy();
    };
  }, [note.id]);
  useLayoutEffect(() => {
    const view = handle.current;
    if (!view) return;
    view.dispatch({
      effects: [mode.reconfigure(editorLayout(source, size)), gutter.reconfigure(numbers ? numbered : [])],
    });
    if (numbers) view.requestMeasure(measureNumbers);
  }, [note.id, source, numbers, size]);
  // Only a tag row under an H1 displays the note status. Share the task
  // index with the board so code examples never affect that status.
  const tasks =
    !source && /^# [^\n]*\n#/.test(note.text) && /\[[ xX]\]/.test(note.text) ? indexNote(note).markers : [];
  const stage = !tasks.length
    ? "Заметка"
    : tasks.some(({ from }) => note.text[from + 1] === " ")
      ? "В работе"
      : "Готово";
  const updated = new Date(note.updated);
  const when =
    updated.toDateString() === new Date().toDateString()
      ? "Сегодня в " + updated.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })
      : updated.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
  return (
    <div
      ref={mount}
      className={"editor-host " + (source ? "source" : "live") + (numbers ? " numbered" : "")}
      style={{ "--stage": JSON.stringify(stage), "--modified": JSON.stringify(when) }}
    >
      {taskHosts?.map((host, i) => createPortal(<ProjectTasks />, host, i))}
    </div>
  );
}
