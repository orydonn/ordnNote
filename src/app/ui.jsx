import React, { createContext, useContext } from "react";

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
