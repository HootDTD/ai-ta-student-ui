import type { Box } from "@/lib/inputs/timeline";
import type { Position } from "./geometry";

export const isOnPaper = ([x0, y0, x1, y1]: Box, { width, height }: { width: number; height: number }): boolean =>
  x1 > 0 && y1 > 0 && x0 < width && y0 < height;

export type Band = { top: number; bottom: number };

export const BAR = { width: 256, height: 56 };

const FRAME_GAP_PX = 12;
const EDGE_GAP_PX = 8;

export const placeBar = ([x0, y0, x1, y1]: Box, width: number, { top, bottom }: Band): Position => {
  const left = Math.max(EDGE_GAP_PX, Math.min(width - EDGE_GAP_PX - BAR.width, (x0 + x1 - BAR.width) / 2));
  const above = y0 - FRAME_GAP_PX - BAR.height;
  const below = y1 + FRAME_GAP_PX;
  const lowest = bottom - BAR.height;
  if (above >= top) return [left, Math.min(above, Math.max(top, lowest))];
  return [left, below >= top && below <= lowest ? below : top];
};
