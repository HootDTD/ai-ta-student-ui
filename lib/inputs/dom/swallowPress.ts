const swallow = (event: Event) => {
  event.preventDefault();
  event.stopPropagation();
};

/** Keeps a press, and any finger that joins it, from reaching anything, up to and including its click. */
export function swallowPress(press: PointerEvent): void {
  const held = new Set([press.pointerId]);
  const listeners = new AbortController();
  const options = { capture: true, signal: listeners.signal };
  swallow(press);
  window.addEventListener("pointerdown", (event) => {
    if (held.size === 0) return listeners.abort();
    held.add(event.pointerId);
    swallow(event);
  }, options);
  window.addEventListener("pointermove", (event) => {
    if (held.has(event.pointerId)) swallow(event);
  }, options);
  for (const type of ["pointerup", "pointercancel"] as const) {
    window.addEventListener(type, (event) => {
      if (held.delete(event.pointerId)) swallow(event);
    }, options);
  }
  window.addEventListener("click", (event) => {
    if (event.detail === 0) return;
    swallow(event);
    listeners.abort();
  }, options);
}
