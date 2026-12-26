import type { Shape } from "@/lib/inputs/contract";
import { constrain, defaultShape, dragShape } from "../geometry";
import { tapOrDrag } from "./drag";
import type { Sample, Tool } from "./tool";

type DrawnKind = Exclude<Shape["kind"], "ink" | "text">;

export const shapeTool = (kind: DrawnKind): Tool => ({ id, input, sample }, { style, view }) => {
  const from = sample.at;
  const base = { ...style, id, carried: false, t0: sample.t };
  const shapeTo = ({ at, shift }: Sample) => dragShape(kind, from, shift ? constrain(kind, from, at) : at);
  return tapOrDrag(
    { input, sample },
    (t) => ({ do: "add", shapes: [{ ...base, ...defaultShape(kind, from, view.scale), t1: t }] }),
    {
      drawn: (to) => [{ ...base, ...shapeTo(to), t1: to.t }],
      end: (to, t) => ({ do: "add", shapes: [{ ...base, ...shapeTo(to), t1: t }] }),
    },
  );
};
