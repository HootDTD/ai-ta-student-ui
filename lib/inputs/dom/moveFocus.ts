const STEPS = new Map([["ArrowDown", 1], ["ArrowRight", 1], ["ArrowUp", -1], ["ArrowLeft", -1]]);
const SIDEWAYS = ["ArrowLeft", "ArrowRight"];

/** Arrow keys walk the buttons of an open panel. Up and Down also enter it. */
export function moveFocus(panel: HTMLElement, event: KeyboardEvent): boolean {
  const step = STEPS.get(event.key);
  if (step === undefined || event.altKey || event.ctrlKey || event.metaKey) return false;
  const buttons = [...panel.querySelectorAll("button")];
  const focused = buttons.findIndex((button) => button === document.activeElement);
  if (focused === -1 && SIDEWAYS.includes(event.key)) return false;
  buttons.at(focused === -1 && step === -1 ? -1 : (focused + step) % buttons.length)?.focus();
  return true;
}
