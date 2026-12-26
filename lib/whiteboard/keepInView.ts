import type { Shape } from "@/lib/inputs/contract";
import { drawnBounds } from "./geometry";
import { type Paper, type Size, fitView, lookFrom, toBoard, toScreen } from "./tools/hand";
import type { View } from "./tools/tool";

const REVEAL_MARGIN_PX = 16;

export const makeRoom = (view: View, shapes: Shape[], before: Size, after: Paper): View => {
  const [left, top] = view.origin;
  const [right, bottom] = toBoard(view, [before.width, before.height]);
  const held: View = { ...view, origin: [left, top + (before.height - after.height) / view.scale] };
  const newTop = held.origin[1];
  const [newRight] = toBoard(held, [after.width, after.height]);
  const isCovered = shapes.some((shape) => {
    const [x0, y0, x1, y1] = drawnBounds(shape);
    const wasSeen = x0 < right && x1 > left && y0 < bottom && y1 > top;
    return wasSeen && (Math.min(x1, right) > newRight || Math.max(y0, top) < newTop);
  });
  return isCovered ? fitView(shapes, after) : held;
};

/** Text may be written past the edge while the board pans along; once written, all of it must show. */
export const revealWritten = (view: View, written: Shape, paper: Paper): View => {
  const [x0, , x1] = drawnBounds(written);
  const [left] = toScreen(view, [x0, 0]);
  const [right] = toScreen(view, [x1, 0]);
  return left < 0 || right > paper.width ? revealView(view, written, paper) : view;
};

const overshoot = (start: number, end: number, from: number, to: number) => Math.min(0, start - from) + Math.max(0, end - to);

export const revealView = (view: View, shape: Shape, paper: Paper): View => {
  const [x0, y0, x1, y1] = drawnBounds(shape);
  const [left, top] = toScreen(view, [x0, y0]);
  const [right, bottom] = toScreen(view, [x1, y1]);
  const [clearLeft, clearRight] = [REVEAL_MARGIN_PX, paper.width - REVEAL_MARGIN_PX];
  const [clearTop, clearBottom] = [paper.clear.top + REVEAL_MARGIN_PX, paper.clear.bottom - REVEAL_MARGIN_PX];
  if (right - left > clearRight - clearLeft || bottom - top > clearBottom - clearTop) return fitView([shape], paper);
  return lookFrom(view, [overshoot(left, right, clearLeft, clearRight), overshoot(top, bottom, clearTop, clearBottom)], [0, 0], 1);
};
