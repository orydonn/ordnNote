import React, { createContext, useContext } from "react";

import { FileText, PenTool, Columns3 } from "lucide-react";
import { documentKinds } from "./documents";
export function DocumentIcon({ kind = "markdown", size = 15 }) {
  const Icon = { markdown: FileText, canvas: PenTool, kanban: Columns3 }[kind];
  return <Icon size={size} className={"doc-icon " + kind} role="img" aria-label={documentKinds[kind]} />;
}
export function showMenu(e, open, type = "new", group) {
  const { left, bottom } = e.currentTarget.getBoundingClientRect();
  open({ type, group, x: left, y: bottom + 5 });
}
export const Desk = createContext(null);
export const useDesk = () => useContext(Desk);

export function Button({ icon: Icon, name, children, run, size = 17, cls = "", ...attr }) {
  return (
    <button type="button" className={"tool " + cls} title={name} aria-label={name} onClick={run} {...attr}>
      {Icon ? <Icon size={size} /> : children}
    </button>
  );
}

export function Brand() {
  return (
    <svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M3 12c0-4.9 4.1-9 9-9h3.5L9 16.8c-2.6.1-6-1.6-6-4.8Z" />
      <path d="M21 12c0 4.9-4.1 9-9 9H8.5L15 7.2c2.6-.1 6 1.6 6 4.8Z" />
    </svg>
  );
}
