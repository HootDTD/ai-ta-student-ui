import type { Shape } from "@/lib/inputs/contract";
import type { Position } from "../geometry";
import type { PointerKind } from "../pointerPolicy";
import type { Frame } from "../render";

export type ToolId = "select" | "hand" | "pen" | "eraser" | "rect" | "ellipse" | "arrow" | "line" | "text";

export const PLACING_TOOLS: ToolId[] = ["rect", "ellipse", "arrow", "line", "text"];

export type TextShape = Extract<Shape, { kind: "text" }>;

export type View = Frame["view"];

export type Style = Pick<Shape, "color" | "width">;

export type SharedStyle = { [Property in keyof Style]: Style[Property] | null };

export type Sample = { at: Position; client: Position; pressure: number; t: number; shift: boolean };

export type GestureStart = { id: string; input: PointerKind; sample: Sample };

export type ToolBoard = { shapes: Shape[]; selection: string[]; tapped: { id: string; t: number } | null; style: Style; view: View };

export type Preview = { drawn: Shape[]; dimmed: string[]; view: View | null };

export type Outcome =
  | { do: "add"; shapes: Shape[] }
  | { do: "update"; shapes: Shape[] }
  | { do: "erase"; ids: string[] }
  | { do: "select"; ids: string[] }
  | { do: "tap"; id: string }
  | { do: "edit"; shape: TextShape }
  | { do: "none" };

export type Gesture = {
  move: (samples: Sample[], board: ToolBoard) => Gesture;
  preview: (predicted: Sample[]) => Preview;
  end: (t: number) => Outcome;
};

export type Tool = (start: GestureStart, board: ToolBoard) => Gesture;
