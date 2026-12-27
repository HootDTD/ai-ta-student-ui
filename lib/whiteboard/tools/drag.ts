import type { Shape } from "@/lib/inputs/contract";
import { isDrag } from "../pointerPolicy";
import type { Gesture, GestureStart, Outcome, Sample } from "./tool";

type Drag = { drawn: (to: Sample) => Shape[]; end: (to: Sample, t: number) => Outcome };

export const dragged = (to: Sample, drag: Drag): Gesture => ({
  move: (samples) => dragged(samples.at(-1) ?? to, drag),
  preview: () => ({ drawn: drag.drawn(to), dimmed: [], view: null }),
  end: (t) => drag.end(to, t),
});

export const tapOrDrag = (start: Omit<GestureStart, "id">, tap: (t: number) => Outcome, drag: Drag): Gesture => ({
  move: (samples) => {
    const to = samples.find(({ client }) => isDrag(start.input, start.sample.client, client));
    return to === undefined ? tapOrDrag(start, tap, drag) : dragged(samples.at(-1) ?? to, drag);
  },
  preview: () => ({ drawn: [], dimmed: [], view: null }),
  end: tap,
});
