import type { Shape } from "@/lib/inputs/contract";
import type { Box } from "@/lib/inputs/timeline";
import { type BoardSide, palette, paper } from "./palette";
import { toScreen } from "./tools/hand";
import { selectionFrame } from "./tools/select";
import type { View } from "./tools/tool";

const HANDLE_PX = 10;

export const frameOnScreen = (selected: Shape[], view: View): Box => {
  const [x0, y0, x1, y1] = selectionFrame(selected, view.scale).box;
  return [...toScreen(view, [x0, y0]), ...toScreen(view, [x1, y1])];
};

export const drawSelection = (context: CanvasRenderingContext2D, framed: Shape[], view: View, side: BoardSide): void => {
  if (framed.length === 0) return;
  const { box: [x0, y0, x1, y1], handles } = selectionFrame(framed, view.scale);
  context.strokeStyle = palette.ink[side];
  context.fillStyle = paper[side];
  context.lineWidth = 1;
  context.strokeRect(...toScreen(view, [x0, y0]), (x1 - x0) * view.scale, (y1 - y0) * view.scale);
  for (const { at } of handles) {
    const [x, y] = toScreen(view, at);
    const corner = [x - HANDLE_PX / 2, y - HANDLE_PX / 2, HANDLE_PX, HANDLE_PX] as const;
    context.fillRect(...corner);
    context.strokeRect(...corner);
  }
};
