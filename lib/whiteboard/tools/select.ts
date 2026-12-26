import type { Shape } from "@/lib/inputs/contract";
import { type Box, boundsOf, shapeBounds } from "@/lib/inputs/timeline";
import { type Corner, type Position, dragShape, hitsShape, moveShapes, resizeShapes } from "../geometry";
import type { PointerKind } from "../pointerPolicy";
import { dragged, tapOrDrag } from "./drag";
import type { Gesture, GestureStart, Outcome, Sample, SharedStyle, Tool, ToolBoard } from "./tool";

type Grip = { on: "corner"; corner: Corner; at: Position } | { on: "shape"; shape: Shape } | { on: "frame" } | { on: "paper" };

const CORNERS = ["nw", "ne", "se", "sw"] as const;
const FRAME_GAP_PX = 8;
const MIN_RESIZABLE_PX = 24;
const HANDLE_REACH_PX: Record<PointerKind, number> = { mouse: 12, pen: 12, touch: 20 };
const DOUBLE_TAP_MS = 500;
const HIT_PX: Record<PointerKind, number> = { mouse: 6, pen: 6, touch: 16 };
const CORNER_CURSORS: Record<Corner, string> = { nw: "nwse-resize", ne: "nesw-resize", se: "nwse-resize", sw: "nesw-resize" };

export const selectedShapes = ({ shapes, selection }: Pick<ToolBoard, "shapes" | "selection">): Shape[] =>
  shapes.filter(({ id }) => selection.includes(id));

export const framedShapes = (board: Pick<ToolBoard, "shapes" | "selection">, drawn: Shape[]): Shape[] => {
  const changing = drawn.filter(({ id }) => board.shapes.some((shape) => shape.id === id));
  return changing.length > 0 ? changing : selectedShapes(board);
};

export const shownStyle = (board: Pick<ToolBoard, "shapes" | "selection" | "style">): SharedStyle => {
  const selected = selectedShapes(board);
  const first = selected.at(0);
  if (first === undefined) return board.style;
  const { color, width } = first;
  return {
    color: selected.every((shape) => shape.color === color) ? color : null,
    width: selected.every((shape) => shape.width === width) ? width : null,
  };
};

const idsOf = (shapes: Shape[]) => shapes.map(({ id }) => id);

const isInside = ([x, y]: Position, [x0, y0, x1, y1]: Box) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

const encloses = (outer: Box, [x0, y0, x1, y1]: Box) => isInside([x0, y0], outer) && isInside([x1, y1], outer);

const cornerOf = ([x0, y0, x1, y1]: Box, corner: Corner): Position => [
  corner.endsWith("w") ? x0 : x1,
  corner.startsWith("n") ? y0 : y1,
];

export const selectionFrame = (selected: Shape[], scale: number) => {
  const [x0, y0, x1, y1] = boundsOf(selected);
  const gap = FRAME_GAP_PX / scale;
  const box: Box = [x0 - gap, y0 - gap, x1 + gap, y1 + gap];
  const isResizable = Math.max(x1 - x0, y1 - y0) * scale >= MIN_RESIZABLE_PX;
  return { box, handles: isResizable ? CORNERS.map((corner) => ({ corner, at: cornerOf(box, corner) })) : [] };
};

const gripAt = (board: ToolBoard, at: Position, input: PointerKind): Grip => {
  const { shapes, view } = board;
  const selected = selectedShapes(board);
  const frame = selected.length === 0 ? null : selectionFrame(selected, view.scale);
  const reach = HANDLE_REACH_PX[input] / view.scale;
  const handle = frame?.handles.find(
    ({ at: [x, y] }) => Math.abs(at[0] - x) <= reach && Math.abs(at[1] - y) <= reach,
  );
  if (handle !== undefined && !isInside(at, boundsOf(selected))) return { on: "corner", ...handle };
  const shape = shapes.findLast((candidate) => hitsShape(candidate, at, HIT_PX[input] / view.scale));
  if (shape !== undefined) return { on: "shape", shape };
  return frame !== null && isInside(at, frame.box) ? { on: "frame" } : { on: "paper" };
};

export const cursorAt = (board: ToolBoard, at: Position): string => {
  const grip = gripAt(board, at, "mouse");
  switch (grip.on) {
    case "corner":
      return CORNER_CURSORS[grip.corner];
    case "shape":
      return board.selection.includes(grip.shape.id) ? "move" : "default";
    case "frame":
      return "move";
    case "paper":
      return "default";
  }
};

const changing = (change: (to: Sample) => Shape[]) => ({
  drawn: change,
  end: (to: Sample): Outcome => ({ do: "update", shapes: change(to) }),
});

const moving = (shapes: Shape[], [x, y]: Position) =>
  changing(({ at }) => moveShapes(shapes, at[0] - x, at[1] - y));

const resizing = (shapes: Shape[], corner: Corner, grabbed: Position) => {
  const [x, y] = cornerOf(boundsOf(shapes), corner);
  return changing(({ at }) => resizeShapes(shapes, corner, [x + at[0] - grabbed[0], y + at[1] - grabbed[1]]));
};

const marquee = ({ id, sample: { at: from, t: t0 } }: GestureStart, shapes: Shape[], kept: string[]) => ({
  drawn: ({ at, t }: Sample): Shape[] => [
    { id, color: "grey", width: "fine", carried: false, t0, t1: t, ...dragShape("rect", from, at) },
  ],
  end: ({ at }: Sample): Outcome => {
    const area: Box = [Math.min(from[0], at[0]), Math.min(from[1], at[1]), Math.max(from[0], at[0]), Math.max(from[1], at[1])];
    const enclosed = shapes.filter((shape) => encloses(area, shapeBounds(shape)));
    return { do: "select", ids: [...new Set([...kept, ...idsOf(enclosed)])] };
  },
});

const toggle = (id: string, selected: string[]): Outcome => ({
  do: "select",
  ids: selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id],
});

const tapShape = (shape: Shape, tapped: ToolBoard["tapped"], t: number): Outcome => {
  const isSecondTap = tapped?.id === shape.id && t - tapped.t <= DOUBLE_TAP_MS;
  return isSecondTap && shape.kind === "text" ? { do: "edit", shape } : { do: "tap", id: shape.id };
};

const grabShape = (start: GestureStart, shape: Shape, selected: Shape[], tapped: ToolBoard["tapped"]): Gesture => {
  const { at, shift } = start.sample;
  const ids = idsOf(selected);
  const others = shift || ids.includes(shape.id) ? selected.filter(({ id }) => id !== shape.id) : [];
  const tap = (t: number) => (shift ? toggle(shape.id, ids) : tapShape(shape, tapped, t));
  return tapOrDrag(start, tap, moving([...others, shape], at));
};

export const select: Tool = (start, board) => {
  const { at, shift } = start.sample;
  const selected = selectedShapes(board);
  const kept = shift ? idsOf(selected) : [];
  const grip = gripAt(board, at, start.input);
  switch (grip.on) {
    case "corner":
      return tapOrDrag(start, () => ({ do: "none" }), resizing(selected, grip.corner, at));
    case "shape":
      return grabShape(start, grip.shape, selected, board.tapped);
    case "frame":
      return tapOrDrag(start, () => ({ do: "select", ids: kept }), moving(selected, at));
    case "paper":
      return tapOrDrag(start, () => ({ do: "select", ids: kept }), marquee(start, board.shapes, kept));
  }
};

export const place: Tool = ({ sample }, board) => {
  const selected = selectedShapes(board);
  const [x0, y0, x1, y1] = boundsOf(selected);
  return dragged(sample, moving(selected, [(x0 + x1) / 2, (y0 + y1) / 2]));
};
