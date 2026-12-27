import type { BoardEvent, InkPoint, Shape } from "@/lib/inputs/contract";

const COLORS = ["ink", "grey", "blue", "red", "green", "amber", "violet"] as const;
const WIDTHS = ["fine", "medium", "bold"] as const;
const KINDS = ["ink", "rect", "ellipse", "arrow", "text"] as const;
const COLUMNS = 8;

const wave = (x: number, y: number, t: number): InkPoint[] =>
  Array.from({ length: 30 }, (_, index) => [x + index * 3, y + 30 + Math.round(24 * Math.sin(index / 4)), 0.3 + index / 60, t + index * 8]);

const shapeAt = (index: number): Shape => {
  const [x, y] = [(index % COLUMNS) * 120, Math.floor(index / COLUMNS) * 100];
  const t0 = index * 1_000;
  const base = {
    id: `shape-${index}`,
    color: COLORS[index % COLORS.length],
    width: WIDTHS[index % WIDTHS.length],
    t0,
    t1: t0 + 500,
    carried: false,
  };
  const kind = KINDS[index % KINDS.length];
  switch (kind) {
    case "ink":
      return { ...base, kind, input: "pen", points: wave(x, y, t0) };
    case "rect":
    case "ellipse":
      return { ...base, kind, x, y, w: 88, h: 60 };
    case "arrow":
      return { ...base, kind, from: [x, y + 60], to: [x + 88, y] };
    case "text":
      return { ...base, kind, x, y: y + 18, w: 60, h: 24, text: `F${index} = mg`, size: 20 };
  }
};

/** Forty shapes of every kind, colour and width. */
export const FORTY_SHAPES = Array.from({ length: 40 }, (_, index): BoardEvent => {
  const shape = shapeAt(index);
  return { t: shape.t1, op: "add", shape };
});
