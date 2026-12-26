const GAP = 8;

type Size = { width: number; height: number };
type Anchor = Pick<DOMRect, "left" | "top" | "bottom" | "width">;
export type Alignment = "center" | "end" | "screen";

export function placePopover(anchor: Anchor, panel: Size, viewport: Size, align: Alignment) {
  const starts = {
    center: anchor.left + (anchor.width - panel.width) / 2,
    end: anchor.left + anchor.width - panel.width,
    screen: (viewport.width - panel.width) / 2,
  };
  const left = Math.max(GAP, Math.min(starts[align], viewport.width - panel.width - GAP));
  const below = anchor.bottom + GAP;
  const fitsBelow = below + panel.height + GAP <= viewport.height;
  return { left, top: fitsBelow ? below : Math.max(GAP, anchor.top - GAP - panel.height) };
}
