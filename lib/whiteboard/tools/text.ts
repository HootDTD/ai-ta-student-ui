import { hitsShape } from "../geometry";
import type { Gesture, TextShape, Tool } from "./tool";

const FONT_SIZE = 20;

const opening = (shape: TextShape): Gesture => ({
  move: () => opening(shape),
  preview: () => ({ drawn: [], dimmed: [], view: null }),
  end: () => ({ do: "edit", shape }),
});

export const text: Tool = ({ id, sample }, { shapes, style }) => {
  const [x, y] = sample.at;
  const existing = shapes.findLast((shape): shape is TextShape => shape.kind === "text" && hitsShape(shape, [x, y], 0));
  return opening(
    existing ?? {
      ...style,
      id,
      kind: "text",
      carried: false,
      t0: sample.t,
      t1: sample.t,
      x,
      y: y - FONT_SIZE / 2,
      w: 0,
      h: FONT_SIZE,
      text: "",
      size: FONT_SIZE,
    },
  );
};
