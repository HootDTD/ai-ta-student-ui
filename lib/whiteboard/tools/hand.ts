import type { Shape } from "@/lib/inputs/contract";
import { boundsOf } from "@/lib/inputs/timeline";
import type { Band } from "../barPlacement";
import type { Position } from "../geometry";
import type { Gesture, Tool, View } from "./tool";

export type Size = { width: number; height: number };
export type Paper = Size & { clear: Band };

const ZOOM_STOPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
const [MIN_ZOOM, MAX_ZOOM] = [Math.min(...ZOOM_STOPS), Math.max(...ZOOM_STOPS)];
const FIT_MARGIN_PX = 24;

const clampZoom = (scale: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));

export const centerOf = ({ width, height }: Size): Position => [width / 2, height / 2];

export const toBoard = ({ origin, scale }: View, [x, y]: Position): Position => [
  origin[0] + x / scale,
  origin[1] + y / scale,
];

export const toScreen = ({ origin, scale }: View, [x, y]: Position): Position => [
  (x - origin[0]) * scale,
  (y - origin[1]) * scale,
];

export const lookFrom = (view: View, from: Position, to: Position, factor: number): View => {
  const held = toBoard(view, from);
  const scale = clampZoom(view.scale * factor);
  return { origin: [held[0] - to[0] / scale, held[1] - to[1] / scale], scale };
};

export const nextZoom = (zoom: number, direction: "in" | "out"): number =>
  direction === "in"
    ? (ZOOM_STOPS.find((stop) => stop > zoom) ?? MAX_ZOOM)
    : (ZOOM_STOPS.findLast((stop) => stop < zoom) ?? MIN_ZOOM);

export const fitView = (shapes: Shape[], { width, clear }: Paper): View => {
  const [x0, y0, x1, y1] = shapes.length === 0 ? [0, 0, 0, 0] : boundsOf(shapes);
  const freeWidth = Math.max(1, width - 2 * FIT_MARGIN_PX);
  const freeHeight = Math.max(1, clear.bottom - clear.top - 2 * FIT_MARGIN_PX);
  const scale = clampZoom(Math.min(1, freeWidth / (x1 - x0), freeHeight / (y1 - y0)));
  return {
    origin: [(x0 + x1 - width / scale) / 2, (y0 + y1 - (clear.top + clear.bottom) / scale) / 2],
    scale,
  };
};

const pan = (held: Position, view: View): Gesture => ({
  move: (samples, board) => {
    const [x, y] = samples.at(-1)?.at ?? held;
    const [left, top] = board.view.origin;
    return pan(held, { ...board.view, origin: [left + held[0] - x, top + held[1] - y] });
  },
  preview: () => ({ drawn: [], dimmed: [], view }),
  end: () => ({ do: "none" }),
});

export const hand: Tool = ({ sample }, { view }) => pan(sample.at, view);
