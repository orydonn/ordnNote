import React, { useLayoutEffect, useRef } from "react";
import { mountGraph } from "./controller.js";

export function Surface({ controller, events, ...props }) {
  const root = useRef();
  const live = useRef(events);
  live.current = events;
  useLayoutEffect(() => {
    const dispatch = Object.fromEntries(
      Object.keys(live.current).map((k) => [k, (...args) => live.current[k](...args)]),
    );
    const api = (controller.current = mountGraph(root.current, props, dispatch));
    return () => {
      api.close();
      controller.current = null;
    };
  }, [props.graph, props.options.orphans]);
  useLayoutEffect(() => {
    controller.current.update(props);
  }, [props.options, props.activeId, props.matches, props.focusId, props.linking, props.blocked]);
  return (
    <div ref={root} tabIndex={0} aria-label="Карта заметок" className="graph-surface">
      <canvas aria-hidden="true" />
      <div className="graph-labels" />
    </div>
  );
}
