import { useLayoutEffect, useRef, useState } from "react";
import { activeBoard, readCanvas, replaceBoard } from "./board.js";

// Content edits are undoable. Navigating, including zooming, does not consume undo steps.
export function useBoards(value, notes, onChange) {
  const [doc, render] = useState(() => readCanvas(value, notes));
  const live = useRef(doc);
  const external = useRef(value);
  const history = useRef({ past: [], future: [] });
  const wheel = useRef(null);
  const save = useRef(onChange);
  useLayoutEffect(() => {
    save.current = onChange;
    if (value === external.current) return;
    external.current = value;
    if (value === live.current) return;
    clearTimeout(wheel.current);
    wheel.current = null;
    history.current = { past: [], future: [] };
    live.current = readCanvas(value, notes);
    render(live.current);
  }, [value, notes, onChange]);

  function flush() {
    if (wheel.current === null) return;
    clearTimeout(wheel.current);
    wheel.current = null;
    save.current(live.current);
  }
  useLayoutEffect(() => {
    window.addEventListener("beforeunload", flush, true);
    window.addEventListener("blur", flush);
    return () => {
      window.removeEventListener("beforeunload", flush, true);
      window.removeEventListener("blur", flush);
      flush();
    };
  }, []);

  function write(next, mode = "edit") {
    if (mode === "edit") {
      const { past, future } = history.current;
      if (past.length >= 60) past.shift();
      past.push(live.current);
      future.length = 0;
    }
    live.current = next;
    render(next);
    clearTimeout(wheel.current);
    wheel.current = null;
    if (mode === "wheel") wheel.current = setTimeout(flush, 150);
    else save.current(next);
  }
  function update(board, mode) {
    write(replaceBoard(live.current, board), mode);
  }
  function undo(redo = false) {
    const { past, future } = history.current;
    const target = (redo ? future : past).pop();
    if (!target) return;
    (redo ? past : future).push(live.current);
    write(target, "navigate");
  }

  return {
    doc,
    board: activeBoard(doc),
    current: () => activeBoard(live.current),
    update,
    write,
    undo,
    flush,
    canUndo: !!history.current.past.length,
    canRedo: !!history.current.future.length,
  };
}
