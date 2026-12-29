import React, { memo, useRef, useCallback } from "react";
import {
  Waypoints,
  PanelsTopLeft,
  Columns3,
  ChartSpline,
  X,
  Sigma,
  SquareFunction,
  CheckCheck,
  AlertCircle,
} from "lucide-react";
import { useDesk, Button } from "./ui";
import { Graph } from "./graph/Graph";
import { Canvas } from "./canvas/Canvas";
import { Tasks } from "./tasks/Tasks";
import { Plots } from "./plots/Plots";
import { insertBlockMath, insertInlineMath } from "./math/math";
import { title } from "./model";

const tools = {
  graph: { icon: Waypoints, name: "Граф", view: memo(Graph) },
  canvas: { icon: PanelsTopLeft, name: "Канвас", view: memo(Canvas) },
  tasks: { icon: Columns3, name: "Задачи", view: memo(Tasks) },
  plots: { icon: ChartSpline, name: "Графики", view: memo(Plots) },
};

export function ToolLinks() {
  const { tool, showTool } = useDesk();
  return (
    <div className="tool-links" role="group" aria-label="Инструменты">
      {Object.entries(tools).map(([id, { name, icon: Icon }], i) => (
        <button
          key={id}
          type="button"
          className="row"
          data-tool={id}
          aria-pressed={tool === id}
          title={name + "  ⌘" + (i + 2)}
          onClick={() => showTool(tool === id ? null : id)}
        >
          <Icon size={16} />
          {name}
        </button>
      ))}
    </div>
  );
}

export function ToolHeader({ children }) {
  const { tool, note, prefs, showTool, saving, error, save } = useDesk();
  const { name, icon: Icon } = tools[tool];
  return (
    <header className="row bar tool-bar">
      {!prefs.sidebar && children}
      <span className="row tool-name">
        <Icon size={17} />
        {name}
      </span>
      <span className="space" />
      {error ? (
        <Button icon={AlertCircle} name="Повторить сохранение" run={save} />
      ) : window.ordn ? (
        <span className="row saved" title={saving ? "Сохранение…" : "Сохранено"}>
          {saving ? "Сохранение…" : <CheckCheck size={15} />}
        </span>
      ) : (
        <span className="demo-label">Демо</span>
      )}
      <button
        className="row tool-back"
        onClick={() => showTool(null)}
        title="К заметкам  ⌘1"
        aria-label="К заметкам"
      >
        <span className="clip">{note ? title(note) + ".md" : "К заметкам"}</span>
        <X size={15} />
      </button>
    </header>
  );
}

// Stable actions let the large views skip renders for save indicators and dialogs.
export function ToolBody() {
  const desk = useDesk();
  const { tool, notes, prefs } = desk;
  const actions = useRef(desk);
  actions.current = desk;
  const openNote = useCallback((id) => actions.current.go(id), []);
  const onChange = useCallback((value) => actions.current.prefsChange({ [tool]: value }), [tool]);
  const editNote = useCallback((id, text) => actions.current.editNote(id, text), []);
  const addNote = useCallback((text) => actions.current.addNote(text), []);
  const insertPlot = useCallback((expressions) => actions.current.insertPlot(expressions), []);
  const View = tools[tool].view;
  return (
    <View
      notes={notes}
      activeId={prefs.activeId}
      value={prefs[tool]}
      onChange={onChange}
      openNote={openNote}
      editNote={editNote}
      addNote={addNote}
      insertPlot={insertPlot}
      updating={desk.plotOrigin?.id === prefs.activeId}
    />
  );
}

export function MathMenu() {
  const { command, editor, openPlots } = useDesk();
  const state = editor.current?.state;
  const selection = state?.selection.main;
  const expression =
    selection &&
    state
      .sliceDoc(selection.from, selection.to)
      .trim()
      .replace(/^\$\$?|\$\$?$/g, "")
      .trim();
  return (
    <section className="popover options math-menu" role="dialog" aria-label="Формулы">
      <button className="row option" onClick={() => command(insertInlineMath)}>
        <Sigma size={16} />В строке
        <span className="space" />
        <kbd>⇧⌘M</kbd>
      </button>
      <button className="row option" onClick={() => command(insertBlockMath)}>
        <SquareFunction size={16} />
        Отдельным блоком
        <span className="space" />
        <kbd>⌥⌘M</kbd>
      </button>
      <hr />
      <button className="row option" onClick={() => openPlots(expression ? [expression] : null)}>
        <ChartSpline size={16} />
        {expression ? "График по выделению" : "Построить график"}
      </button>
      <hr />
      <p className="formula-hint">
        В формуле нажми <kbd>\</kbd> для подсказок. Переход между полями — <kbd>Tab</kbd>.
      </p>
    </section>
  );
}
