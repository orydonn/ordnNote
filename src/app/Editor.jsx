import React, { useLayoutEffect, useRef } from "react";
import { EditorState, Compartment } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, placeholder } from "@codemirror/view";
import { closeCompletion } from "@codemirror/autocomplete";
import { history, defaultKeymap, historyKeymap, indentWithTab } from "@codemirror/commands";
import { search, searchKeymap } from "@codemirror/search";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { clickedLink, extras, livePreview, sourceMode } from "./live";
import { formattingKeys } from "./commands";
import { wikiLinks } from "./wiki";
import { mathExtension, mathMarkdown } from "./math/math";
import { plotExtension } from "./plotBlock";

const mode = new Compartment(),
  gutter = new Compartment();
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
export function Editor({ note, notes = [], source, numbers, handle, change, visit, focusNew, openPlots }) {
  const mount = useRef(null),
    cache = useRef(new Map()),
    actions = useRef(null);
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
          plotExtension((expressions, origin) => actions.current.openPlots(expressions, origin)),
          mode.of(sourceMode.of(source)),
          gutter.of(numbers ? lineNumbers() : []),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) actions.current.change(note.id, update.state.doc.toString());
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
    if (focusNew.current === note.id) {
      focusNew.current = null;
      view.dispatch({ selection: { anchor: state.doc.length } });
      view.focus();
    } else if (prior) view.focus();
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
    if (view)
      view.dispatch({
        effects: [mode.reconfigure(sourceMode.of(source)), gutter.reconfigure(numbers ? lineNumbers() : [])],
      });
  }, [note.id, source, numbers]);
  const tasks = note.text.match(/^[ \t]*[-+*] \[[ xX]\] /gm) ?? [];
  const stage = tasks.length ? (tasks.every((t) => /\[[xX]\]/.test(t)) ? "Готово" : "В работе") : "Заметка";
  const updated = new Date(note.updated);
  const when =
    updated.toDateString() === new Date().toDateString()
      ? "Сегодня в " + updated.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })
      : updated.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
  return (
    <div
      ref={mount}
      className={"editor-host " + (source ? "source" : "live") + (numbers ? " numbered" : "")}
      style={{ "--stage": JSON.stringify("●  " + stage), "--modified": JSON.stringify(when) }}
    />
  );
}
