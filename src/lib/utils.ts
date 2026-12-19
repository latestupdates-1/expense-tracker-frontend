/** Joins conditional class names, skipping falsy values. */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

/**
 * True when the event target is an element that accepts text input, so global
 * single-key shortcuts (like `[` or `N`) can ignore keystrokes while typing.
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tagName = target.tagName;
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true;
  }
  return target.closest("[contenteditable='true']") !== null;
}

/** True when any modal dialog is currently open in the document. */
export function isAnyDialogOpen(): boolean {
  return document.querySelector("dialog[open]") !== null;
}
