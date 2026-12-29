import React, { useRef, useState } from "react";
import {
  Excalidraw,
  convertToExcalidrawElements,
  hashElementsVersion,
  serializeAsJSON,
  CaptureUpdateAction,
  viewportCoordsToSceneCoords,
} from "@excalidraw/excalidraw";
import { legacyShapes, noteShape } from "./legacy.js";
import { dragType, scene } from "../documents.js";
import { title } from "../model.js";

const convert = (shapes) => convertToExcalidrawElements(shapes, { regenerateIds: false });
export const convertBoard = (board, notes) => scene(convert(legacyShapes(board, notes)));
const options = {
  canvasActions: {
    loadScene: false,
    saveToActiveFile: false,
    export: { saveFileToDisk: true },
    toggleTheme: false,
  },
};
function readScene(raw, view) {
  const data = JSON.parse(raw);
  if (data?.type !== "excalidraw" || !Array.isArray(data.elements))
    throw new Error("Неизвестный формат рисунка");
  return { ...data, appState: { ...data.appState, ...view }, scrollToContent: !view };
}
export default function Drawing({ note, notes, onSave, openNote, viewports }) {
  const [initialData] = useState(() => readScene(note.drawing, viewports.get(note.id)));
  const api = useRef(null);
  const last = useRef(null);
  const touched = useRef(false);
  const touch = () => {
    touched.current = true;
  };
  const save = (elements, state, files) => {
    // Keep the viewport between tab visits without rewriting the file on every pan.
    if (touched.current)
      viewports.set(note.id, { scrollX: state.scrollX, scrollY: state.scrollY, zoom: state.zoom });
    // A stroke/drag can fire many times per frame. Serialize the completed change.
    if (
      state.newElement ||
      state.resizingElement ||
      state.isRotating ||
      state.selectedElementsAreBeingDragged
    )
      return;
    // Selection, panning and hovering also call onChange. Never rewrite a file during restoration.
    const version =
      hashElementsVersion(elements) + ":" + state.viewBackgroundColor + ":" + Object.keys(files).length;
    if (last.current === version) return;
    last.current = version;
    if (touched.current) onSave(note.id, serializeAsJSON(elements, state, files, "local"));
  };
  function link(element, event) {
    event.preventDefault();
    const id = element.link?.match(/^ordnnote:\/\/note\/([^/]+)$/)?.[1];
    if (id) openNote(id);
    else if (/^https?:\/\//i.test(element.link)) window.ordn?.browse(element.link);
  }
  function drag(e) {
    if (!e.dataTransfer.types.includes(dragType)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    e.currentTarget.classList.add("drop-note");
  }
  function drop(e) {
    e.currentTarget.classList.remove("drop-note");
    touch();
    const id = e.dataTransfer.getData(dragType);
    if (!id) return;
    e.preventDefault();
    e.stopPropagation();
    const target = notes.find((n) => n.id === id);
    const editor = api.current;
    if (!editor || !target || target === note) return;
    const { x, y } = viewportCoordsToSceneCoords(e, editor.getAppState());
    editor.updateScene({
      elements: [...editor.getSceneElements(), ...convert([noteShape(target, x - 137, y - 79)])],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  }
  return (
    <section
      className="sketch-host"
      aria-label="Холст"
      onPointerDownCapture={touch}
      onKeyDownCapture={touch}
      onPasteCapture={touch}
      onWheelCapture={touch}
      onDragOverCapture={drag}
      onDragLeaveCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove("drop-note");
      }}
      onDropCapture={drop}
    >
      <Excalidraw
        name={title(note)}
        excalidrawAPI={(v) => {
          api.current = v;
        }}
        initialData={initialData}
        langCode="ru-RU"
        theme="dark"
        autoFocus
        handleKeyboardGlobally={false}
        validateEmbeddable={false}
        aiEnabled={false}
        UIOptions={options}
        onChange={save}
        onLinkOpen={link}
      />
    </section>
  );
}
