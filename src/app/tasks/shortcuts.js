// The document may stay mounted behind the global tasks view or a workspace dialog.
export function canUseTaskShortcuts(event, element) {
  return !!(
    (event.metaKey || event.ctrlKey) &&
    !event.altKey &&
    !event.shiftKey &&
    !event.defaultPrevented &&
    !event.isComposing &&
    element &&
    !element.closest("[hidden]") &&
    !element.ownerDocument.querySelector(".workbench .overlay")
  );
}
