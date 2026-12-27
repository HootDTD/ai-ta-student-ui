import type { Shape } from "@/lib/inputs/contract";
import type { Box } from "@/lib/inputs/timeline";
import type { BoardStore } from "./boardStore";
import type { PointerKind } from "./pointerPolicy";
import { addShapes, eraseShapes, updateShapes } from "./scene";
import { eraser } from "./tools/eraser";
import { hand } from "./tools/hand";
import { pen } from "./tools/pen";
import { place, select, selectedShapes } from "./tools/select";
import { shapeTool } from "./tools/shape";
import { text } from "./tools/text";
import type { Gesture, Outcome, Preview, Sample, TextShape, Tool, ToolId } from "./tools/tool";

type Stroke = { input: PointerKind; gesture: Gesture; predicted: Sample[]; bounds: Box };

const TOOLS: Record<ToolId, Tool> = {
  select,
  hand,
  pen,
  eraser,
  rect: shapeTool("rect"),
  ellipse: shapeTool("ellipse"),
  arrow: shapeTool("arrow"),
  line: shapeTool("line"),
  text,
};

export const newId = () => crypto.getRandomValues(new Uint32Array(2)).join("-");

const widen = (bounds: Box, samples: Sample[]): Box =>
  samples.reduce<Box>(
    ([x0, y0, x1, y1], { client: [x, y] }) => [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)],
    bounds,
  );

export const createStrokes = ({ read, change, log, notify }: BoardStore, edit: (shape: TextShape) => void) => {
  let stroke: Stroke | null = null;

  const showAdded = (shapes: Shape[], input: PointerKind) => {
    const isDrawnShape = shapes.every(({ kind }) => kind !== "ink");
    if (isDrawnShape && input === "mouse" && !read().keepTool) {
      change({ tool: "select", selection: shapes.map(({ id }) => id) });
    }
  };

  const apply = (outcome: Outcome, input: PointerKind, t: number) => {
    switch (outcome.do) {
      case "add":
        log(addShapes(read().events, outcome.shapes, t));
        return showAdded(outcome.shapes, input);
      case "update":
        log(updateShapes(read().events, outcome.shapes, t));
        return change({ selection: outcome.shapes.map(({ id }) => id) });
      case "erase":
        return log(eraseShapes(read().events, outcome.ids, t));
      case "select":
        return change({ selection: outcome.ids });
      case "tap":
        return change({ selection: [outcome.id], tapped: { id: outcome.id, t } });
      case "edit":
        return edit(outcome.shape);
      case "none":
        return;
    }
  };

  const discard = () => {
    stroke = null;
    change({ strokeActive: false });
  };

  return {
    begin: (input: PointerKind, erasing: boolean, sample: Sample) => {
      const { tool: chosen, placing } = read();
      const tool = erasing ? eraser : placing && selectedShapes(read()).length > 0 ? place : TOOLS[chosen];
      const [x, y] = sample.client;
      stroke = { input, gesture: tool({ id: newId(), input, sample }, read()), predicted: [], bounds: [x, y, x, y] };
      change({ strokeActive: true, placing: false });
    },
    extend: (samples: Sample[], predicted: Sample[]) => {
      if (stroke === null) return;
      const gesture = stroke.gesture.move(samples, read());
      stroke = { ...stroke, gesture, predicted, bounds: widen(stroke.bounds, samples) };
      const { view } = gesture.preview([]);
      if (view === null) notify();
      else change({ view });
    },
    forgetPredicted: () => {
      if (stroke === null || stroke.predicted.length === 0) return;
      stroke = { ...stroke, predicted: [] };
      notify();
    },
    finish: (t: number) => {
      if (stroke === null) return;
      const { gesture, input } = stroke;
      discard();
      apply(gesture.end(t), input, t);
    },
    discard,
    preview: (): Preview | null => stroke && stroke.gesture.preview(stroke.predicted),
    strokeBounds: (): Box | null => stroke && stroke.bounds,
  };
};
