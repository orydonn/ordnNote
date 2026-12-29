import React, { Component, useEffect, useState } from "react";
import * as DOM from "react-dom";
import * as runtime from "react/jsx-runtime";

let ready, loaded;
export function loadDrawing() {
  return (ready ??= new Promise((resolve, reject) => {
    window.ordnShared = { react: React, "react-dom": DOM, "react/jsx-runtime": runtime };
    if (window.inlineDrawing) {
      resolve(window.inlineDrawing());
      return;
    }
    const tag = document.createElement("script");
    tag.src = "./drawing.js";
    tag.integrity = __DRAWING_HASH__;
    tag.onload = () => resolve(window.ordnDrawing);
    tag.onerror = () => reject(new Error("Не удалось загрузить редактор холста."));
    document.head.append(tag);
  }).then((module) => (loaded = module)));
}
class Boundary extends Component {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <div className="sketch-state" role="alert">
        Не удалось открыть холст. Исходный файл сохранён без изменений.
      </div>
    ) : (
      this.props.children
    );
  }
}
// Render as soon as the local script has loaded, including when switching
// tabs during the first load. Further visits use the cached module directly.
function Editor(props) {
  const [engine, setEngine] = useState(loaded);
  useEffect(() => {
    if (engine) return;
    let active = true;
    loadDrawing().then(
      (value) => {
        if (active) setEngine(value);
      },
      (error) => {
        if (active) setEngine({ error });
      },
    );
    return () => {
      active = false;
    };
  }, [engine]);
  if (!engine) return <div className="sketch-state">Открываем холст…</div>;
  if (engine.error) throw engine.error;
  const Drawing = engine.default;
  return <Drawing {...props} />;
}

export function Canvas(props) {
  return (
    <Boundary>
      <Editor {...props} />
    </Boundary>
  );
}
