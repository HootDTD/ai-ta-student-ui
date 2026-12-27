import type { InkPoint, Shape } from "@/lib/inputs/contract";
import { type Box, boundsOf, shapeBounds } from "@/lib/inputs/timeline";
import { strokeWidths } from "./stroke";

export type Position = readonly [x: number, y: number];
export type Corner = "nw" | "ne" | "se" | "sw";

type BoxKind = "rect" | "ellipse";
type LineKind = "line" | "arrow";
type DrawnShape =
  | { kind: BoxKind; x: number; y: number; w: number; h: number }
  | { kind: LineKind; from: Position; to: Position };

type Scaling = { sx: number; sy: number; dx: number; dy: number };

const DEFAULT_WIDTH_PX = 160;
const DEFAULT_HEIGHT_PX = 100;
const ANGLE_STEP = Math.PI / 12;
const ARROW_HEAD_ANGLE = Math.PI / 6;
const ELLIPSE_SEGMENTS = 64;
const MIN_EXTENT = 8;
const OPPOSITE: Record<Corner, Corner> = { nw: "se", ne: "sw", se: "nw", sw: "ne" };

const along = ([x, y]: Position, angle: number, distance: number): Position => [
  x + Math.cos(angle) * distance,
  y + Math.sin(angle) * distance,
];

export const constrain = (kind: DrawnShape["kind"], from: Position, to: Position): Position => {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  if (kind === "line" || kind === "arrow") {
    return along(from, Math.round(Math.atan2(dy, dx) / ANGLE_STEP) * ANGLE_STEP, Math.hypot(dx, dy));
  }
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return [from[0] + (dx < 0 ? -side : side), from[1] + (dy < 0 ? -side : side)];
};

export const dragShape = (kind: DrawnShape["kind"], from: Position, to: Position): DrawnShape => {
  if (kind === "line" || kind === "arrow") return { kind, from, to };
  const [x, y] = [Math.min(from[0], to[0]), Math.min(from[1], to[1])];
  return { kind, x, y, w: Math.abs(to[0] - from[0]), h: Math.abs(to[1] - from[1]) };
};

export const defaultShape = (kind: DrawnShape["kind"], [x, y]: Position, zoom: number): DrawnShape => {
  const halfWidth = DEFAULT_WIDTH_PX / zoom / 2;
  const halfHeight = kind === "line" || kind === "arrow" ? 0 : DEFAULT_HEIGHT_PX / zoom / 2;
  return dragShape(kind, [x - halfWidth, y - halfHeight], [x + halfWidth, y + halfHeight]);
};

const arrowOutline = (from: Position, to: Position, lineWidth: number): Position[] => {
  const back = Math.atan2(from[1] - to[1], from[0] - to[0]);
  const head = Math.min(8 + 3 * lineWidth, Math.hypot(to[0] - from[0], to[1] - from[1]) / 2);
  return [from, to, along(to, back - ARROW_HEAD_ANGLE, head), to, along(to, back + ARROW_HEAD_ANGLE, head)];
};

export const shapeOutline = (
  shape: Exclude<Shape, { kind: "text" }>,
  lineWidth = strokeWidths[shape.width],
): Position[] => {
  switch (shape.kind) {
    case "ink":
      return shape.points.map(([x, y]) => [x, y]);
    case "line":
      return [shape.from, shape.to];
    case "arrow":
      return arrowOutline(shape.from, shape.to, lineWidth);
    case "rect": {
      const { nw, ne, se, sw } = boxCorners(shapeBounds(shape));
      return [nw, ne, se, sw, nw];
    }
    case "ellipse":
      return Array.from({ length: ELLIPSE_SEGMENTS + 1 }, (_, index) => {
        const angle = (index / ELLIPSE_SEGMENTS) * 2 * Math.PI;
        return [shape.x + (shape.w / 2) * (1 + Math.cos(angle)), shape.y + (shape.h / 2) * (1 + Math.sin(angle))];
      });
  }
};

export const drawnBounds = (shape: Shape): Box => {
  if (shape.kind === "text") return shapeBounds(shape);
  const outline = shapeOutline(shape);
  const reach = strokeWidths[shape.width] / 2;
  const [xs, ys] = [outline.map(([x]) => x), outline.map(([, y]) => y)];
  return [Math.min(...xs) - reach, Math.min(...ys) - reach, Math.max(...xs) + reach, Math.max(...ys) + reach];
};

const distanceToSegment = ([x, y]: Position, a: Position, b: Position): number => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const lengthSquared = dx * dx + dy * dy;
  const projection = lengthSquared === 0 ? 0 : ((x - a[0]) * dx + (y - a[1]) * dy) / lengthSquared;
  const nearest = Math.min(1, Math.max(0, projection));
  return Math.hypot(x - a[0] - nearest * dx, y - a[1] - nearest * dy);
};

const distanceToBox = ([x, y]: Position, [x0, y0, x1, y1]: Box): number =>
  Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));

export const hitsShape = (shape: Shape, at: Position, radius: number): boolean => {
  if (shape.kind === "text") return distanceToBox(at, shapeBounds(shape)) <= radius;
  const reach = radius + strokeWidths[shape.width] / 2;
  return shapeOutline(shape).some((point, index, outline) => {
    const previous = outline[index - 1] ?? point;
    return distanceToSegment(at, previous, point) <= reach;
  });
};

const boxCorners = ([x0, y0, x1, y1]: Box): Record<Corner, Position> => ({
  nw: [x0, y0],
  ne: [x1, y0],
  se: [x1, y1],
  sw: [x0, y1],
});

const applyScaling = (shape: Shape, { sx, sy, dx, dy }: Scaling): Shape => {
  const place = ([x, y]: Position): Position => [x * sx + dx, y * sy + dy];
  switch (shape.kind) {
    case "ink":
      return {
        ...shape,
        points: shape.points.map(([x, y, pressure, t]): InkPoint => [...place([x, y]), pressure, t]),
      };
    case "line":
    case "arrow":
      return { ...shape, from: place(shape.from), to: place(shape.to) };
    case "rect":
    case "ellipse":
    case "text": {
      const [x, y] = place([shape.x, shape.y]);
      const box = { x, y, w: shape.w * sx, h: shape.h * sy };
      return shape.kind === "text" ? { ...shape, ...box, size: shape.size * sy } : { ...shape, ...box };
    }
  }
};

const scaleAbout = (shapes: Shape[], [x, y]: Position, sx: number, sy: number): Shape[] =>
  shapes.map((shape) => applyScaling(shape, { sx, sy, dx: x * (1 - sx), dy: y * (1 - sy) }));

const limitFactor = (factor: number, extent: number) => Math.max(factor, Math.min(1, MIN_EXTENT / extent));

const dragFactor = (anchor: number, corner: number, to: number): number =>
  corner === anchor ? 1 : limitFactor((to - anchor) / (corner - anchor), Math.abs(corner - anchor));

export const moveShapes = (shapes: Shape[], dx: number, dy: number): Shape[] =>
  shapes.map((shape) => applyScaling(shape, { sx: 1, sy: 1, dx, dy }));

export const scaleShapes = (shapes: Shape[], factor: number): Shape[] => {
  const [x0, y0, x1, y1] = boundsOf(shapes);
  const limited = limitFactor(factor, Math.max(x1 - x0, y1 - y0));
  return scaleAbout(shapes, [(x0 + x1) / 2, (y0 + y1) / 2], limited, limited);
};

export const resizeShapes = (shapes: Shape[], corner: Corner, to: Position): Shape[] => {
  const corners = boxCorners(boundsOf(shapes));
  const anchor = corners[OPPOSITE[corner]];
  const sx = dragFactor(anchor[0], corners[corner][0], to[0]);
  const sy = dragFactor(anchor[1], corners[corner][1], to[1]);
  const larger = Math.max(sx, sy);
  return shapes.some(({ kind }) => kind === "text")
    ? scaleAbout(shapes, anchor, larger, larger)
    : scaleAbout(shapes, anchor, sx, sy);
};
