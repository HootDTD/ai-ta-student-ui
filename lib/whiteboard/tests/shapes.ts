import type { InkPoint, Shape } from "@/lib/inputs/contract";

type Kind<K extends Shape["kind"]> = Extract<Shape, { kind: K }>;

const base = { color: "ink", width: "medium", t0: 0, t1: 0, carried: false } as const;

export const ink = (id: string, points: InkPoint[], fields: Partial<Kind<"ink">> = {}): Kind<"ink"> => ({
  ...base, id, kind: "ink", input: "pen", points, ...fields,
});

export const box = (id: string, fields: Partial<Kind<"rect" | "ellipse">> = {}): Kind<"rect" | "ellipse"> => ({
  ...base, id, kind: "rect", x: 0, y: 0, w: 100, h: 60, ...fields,
});

export const line = (id: string, fields: Partial<Kind<"line" | "arrow">> = {}): Kind<"line" | "arrow"> => ({
  ...base, id, kind: "line", from: [0, 0], to: [100, 0], ...fields,
});

export const text = (id: string, fields: Partial<Kind<"text">> = {}): Kind<"text"> => ({
  ...base, id, kind: "text", x: 0, y: 0, w: 40, h: 24, text: "v1", size: 20, ...fields,
});
