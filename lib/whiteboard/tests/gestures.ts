import type { Position } from "../geometry";
import type { Sample, ToolBoard } from "../tools/tool";

export const sample = (at: Position, t: number): Sample => ({ at, client: at, pressure: 0.5, t, shift: false });

export const toolBoard = (fields: Partial<ToolBoard> = {}): ToolBoard => ({
  shapes: [],
  selection: [],
  tapped: null,
  style: { color: "blue", width: "bold" },
  view: { origin: [0, 0], scale: 1 },
  ...fields,
});
