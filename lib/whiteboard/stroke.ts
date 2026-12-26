import { getStroke } from "perfect-freehand";
import type { InkPoint, Shape } from "@/lib/inputs/contract";

export type InkShape = Extract<Shape, { kind: "ink" }>;

export const strokeWidths: Record<Shape["width"], number> = { fine: 2, medium: 3.5, bold: 6 };

const PRESSURE_THINNING: Record<Shape["width"], number> = { fine: 0.4, medium: 3 / 7, bold: 5 / 12 };

const SIMULATED_THINNING = 0.15;

const paths = new WeakMap<InkShape, Path2D>();

export const strokeOutline = ({ input, points, width }: InkShape): [x: number, y: number][] =>
  getStroke(points.map(([x, y, pressure]) => (input === "pen" ? [x, y, pressure] : [x, y])), {
    size: strokeWidths[width],
    thinning: input === "pen" ? PRESSURE_THINNING[width] : SIMULATED_THINNING,
    simulatePressure: input !== "pen",
    last: true,
  });

const tracePath = (outline: [x: number, y: number][]): Path2D => {
  const path = new Path2D();
  outline.forEach(([x, y], index) => {
    const [nextX, nextY] = outline[(index + 1) % outline.length] ?? [x, y];
    const middle = [(x + nextX) / 2, (y + nextY) / 2] as const;
    if (index === 0) path.moveTo(...middle);
    else path.quadraticCurveTo(x, y, ...middle);
  });
  path.closePath();
  return path;
};

const restingPoint = ({ points: [first, ...rest] }: InkShape): InkPoint | undefined =>
  rest.every(([x, y]) => x === first?.[0] && y === first[1]) ? first : undefined;

const dotPath = ({ input, points, width }: InkShape, [x, y]: InkPoint): Path2D => {
  const pressure = Math.max(...points.map((point) => point[2]));
  const thinning = input === "pen" ? PRESSURE_THINNING[width] : 0;
  const diameter = strokeWidths[width] * (1 + thinning * (2 * pressure - 1));
  const path = new Path2D();
  path.arc(x, y, diameter / 2, 0, 2 * Math.PI);
  return path;
};

export const strokePath = (shape: InkShape): Path2D => {
  const cached = paths.get(shape);
  if (cached !== undefined) return cached;
  const dot = restingPoint(shape);
  const path = dot ? dotPath(shape, dot) : tracePath(strokeOutline(shape));
  paths.set(shape, path);
  return path;
};
