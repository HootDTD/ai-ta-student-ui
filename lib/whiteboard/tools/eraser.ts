import { type Position, hitsShape } from "../geometry";
import type { PointerKind } from "../pointerPolicy";
import type { Gesture, Tool, ToolBoard } from "./tool";

const RADIUS_PX: Record<PointerKind, number> = { mouse: 12, pen: 12, touch: 20 };

const pathBetween = ([x0, y0]: Position, [x1, y1]: Position, step: number): Position[] => {
  const count = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
  return Array.from({ length: count }, (_, index) => {
    const share = (index + 1) / count;
    return [x0 + (x1 - x0) * share, y0 + (y1 - y0) * share];
  });
};

const touchedBy = (path: Position[], radius: number, { shapes }: ToolBoard, touched: string[]): string[] => {
  const hits = shapes.filter(
    (shape) => !touched.includes(shape.id) && path.some((at) => hitsShape(shape, at, radius)),
  );
  return [...touched, ...hits.map(({ id }) => id)];
};

const erase = (touched: string[], last: Position, radiusPx: number): Gesture => ({
  move: (samples, board) => {
    const radius = radiusPx / board.view.scale;
    const stops = [last, ...samples.map(({ at }) => at)];
    const path = stops.slice(1).flatMap((at, index) => pathBetween(stops[index] ?? at, at, radius));
    return erase(touchedBy(path, radius, board, touched), stops.at(-1) ?? last, radiusPx);
  },
  preview: () => ({ drawn: [], dimmed: touched, view: null }),
  end: () => ({ do: "erase", ids: touched }),
});

export const eraser: Tool = ({ input, sample }, board) => {
  const radiusPx = RADIUS_PX[input];
  return erase(touchedBy([sample.at], radiusPx / board.view.scale, board, []), sample.at, radiusPx);
};
