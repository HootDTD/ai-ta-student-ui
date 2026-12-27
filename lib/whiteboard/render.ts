import type { Shape } from "@/lib/inputs/contract";
import { type Position, shapeOutline } from "./geometry";
import { type PaletteSide, palette, paper } from "./palette";
import { type InkShape, strokePath, strokeWidths } from "./stroke";

export type Context2D = Pick<
  CanvasRenderingContext2D,
  | "beginPath"
  | "ellipse"
  | "fill"
  | "fillRect"
  | "fillStyle"
  | "fillText"
  | "font"
  | "lineCap"
  | "lineJoin"
  | "lineTo"
  | "lineWidth"
  | "moveTo"
  | "setTransform"
  | "stroke"
  | "strokeStyle"
  | "textBaseline"
>;

export type TextMeasurer = { font: string; measureText: (text: string) => { width: number } };

type View = { origin: Position; scale: number };
export type Frame = { side: PaletteSide; view: View; width: number; height: number };

const LINE_HEIGHT = 1.2;

const textFont = (size: number) => `${size}px system-ui, sans-serif`;

export const measureText = (context: TextMeasurer, text: string, size: number): { w: number; h: number } => {
  context.font = textFont(size);
  const lines = text.split("\n");
  return {
    w: Math.max(...lines.map((line) => context.measureText(line).width)),
    h: lines.length * size * LINE_HEIGHT,
  };
};

const drawText = (context: Context2D, { x, y, text, size }: Extract<Shape, { kind: "text" }>) => {
  context.font = textFont(size);
  context.textBaseline = "middle";
  text.split("\n").forEach((line, index) => context.fillText(line, x, y + (index + 0.5) * size * LINE_HEIGHT));
};

const drawInk = (context: Context2D, shape: InkShape, thinnest: number) => {
  const path = strokePath(shape);
  const missingWidth = thinnest - strokeWidths[shape.width];
  context.fill(path);
  if (missingWidth <= 0) return;
  context.lineWidth = missingWidth;
  context.stroke(path);
};

const traceOutline = (context: Context2D, outline: Position[]) =>
  outline.forEach(([x, y], index) => (index === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));

export const drawShape = (context: Context2D, shape: Shape, side: PaletteSide, thinnest = 0): void => {
  const color = palette[shape.color][side];
  context.fillStyle = color;
  context.strokeStyle = color;
  context.lineCap = "round";
  context.lineJoin = "round";
  if (shape.kind === "ink") {
    drawInk(context, shape, thinnest);
    return;
  }
  if (shape.kind === "text") {
    drawText(context, shape);
    return;
  }
  context.lineWidth = Math.max(thinnest, strokeWidths[shape.width]);
  context.beginPath();
  if (shape.kind === "ellipse") {
    const [rx, ry] = [shape.w / 2, shape.h / 2];
    context.ellipse(shape.x + rx, shape.y + ry, rx, ry, 0, 0, 2 * Math.PI);
  } else {
    traceOutline(context, shapeOutline(shape, context.lineWidth));
  }
  context.stroke();
};

export const drawBoard = (context: Context2D, shapes: Shape[], { side, view, width, height }: Frame, thinnest = 0): void => {
  const { origin, scale } = view;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = paper[side];
  context.fillRect(0, 0, width, height);
  context.setTransform(scale, 0, 0, scale, -origin[0] * scale, -origin[1] * scale);
  shapes.forEach((shape) => drawShape(context, shape, side, thinnest));
};
