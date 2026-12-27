import type { Shape } from "@/lib/inputs/contract";

export type Box = readonly [x0: number, y0: number, x1: number, y1: number];

const RENDER_PADDING = 24;

const union = (a: Box, b: Box): Box => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.max(a[2], b[2]),
  Math.max(a[3], b[3]),
];

export const shapeBounds = (shape: Shape): Box => {
  switch (shape.kind) {
    case "ink":
      return shape.points.map(([x, y]): Box => [x, y, x, y]).reduce(union);
    case "line":
    case "arrow":
      return union([...shape.from, ...shape.from], [...shape.to, ...shape.to]);
    case "rect":
    case "ellipse":
    case "text":
      return [shape.x, shape.y, shape.x + shape.w, shape.y + shape.h];
  }
};

export const boundsOf = (shapes: Shape[]): Box => shapes.map(shapeBounds).reduce(union);

export const renderCrop = (visible: Shape[]): Box | null => {
  if (visible.length === 0) return null;
  const [x0, y0, x1, y1] = boundsOf(visible);
  return [x0 - RENDER_PADDING, y0 - RENDER_PADDING, x1 + RENDER_PADDING, y1 + RENDER_PADDING];
};
