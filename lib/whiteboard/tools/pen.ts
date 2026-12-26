import type { InkPoint } from "@/lib/inputs/contract";
import type { InkShape } from "../stroke";
import type { Gesture, Sample, Tool } from "./tool";

const round = (value: number, decimals: number) => Number(value.toFixed(decimals));

const inkPoint = ({ at, pressure, t }: Sample): InkPoint => [round(at[0], 2), round(at[1], 2), round(pressure, 3), t];

const withPoints = (shape: InkShape, samples: Sample[]): InkShape => ({
  ...shape,
  points: [...shape.points, ...samples.map(inkPoint)],
});

const stroke = (shape: InkShape): Gesture => ({
  move: (samples) => stroke(withPoints(shape, samples)),
  preview: (predicted) => ({ drawn: [withPoints(shape, predicted)], dimmed: [], view: null }),
  end: (t) => ({ do: "add", shapes: [{ ...shape, t1: t }] }),
});

export const pen: Tool = ({ id, input, sample }, { style }) =>
  stroke({
    ...style,
    id,
    kind: "ink",
    input,
    carried: false,
    t0: sample.t,
    t1: sample.t,
    points: [inkPoint(sample)],
  });
