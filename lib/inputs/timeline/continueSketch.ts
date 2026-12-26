import type { BoardEvent, Shape } from "@/lib/inputs/contract";
import { visibleShapes } from "./log";

const carry = (shape: Shape): Shape => {
  const carried = { ...shape, t0: 0, t1: 0, carried: true };
  if (carried.kind !== "ink") return carried;
  return { ...carried, points: carried.points.map(([x, y, pressure]) => [x, y, pressure, 0]) };
};

export const continueSketch = (events: BoardEvent[]): BoardEvent[] =>
  visibleShapes(events).map((shape) => ({ t: 0, op: "add", shape: carry(shape) }));
