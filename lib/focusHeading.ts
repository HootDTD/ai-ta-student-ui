// The browser's own :focus-visible also matches focus moved by code after a page load or from a text box.
let fromKeyboard = false;
if (typeof window !== "undefined") {
  window.addEventListener("keydown", () => { fromKeyboard = true; }, true);
  window.addEventListener("pointerdown", () => { fromKeyboard = false; }, true);
}

/** Move focus to a heading, so a screen reader announces it, with a visible box only for a keyboard user. */
export function focusHeading(node: HTMLElement) {
  node.toggleAttribute("data-quiet-focus", !fromKeyboard);
  node.focus({ preventScroll: true });
}
