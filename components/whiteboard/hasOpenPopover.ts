export const hasOpenPopover = (canvas: HTMLElement): boolean =>
  canvas.closest("dialog")?.querySelector("[popover]:not([inert])") != null;
