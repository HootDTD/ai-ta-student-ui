export const focusCanvas = (within: Element | null) => {
  const canvas = within?.closest("dialog")?.querySelector<HTMLElement>("[role=application]");
  canvas?.focus({ preventScroll: true });
  return canvas;
};
