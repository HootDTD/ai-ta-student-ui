import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BoardEvent, Shape } from "@/lib/inputs/contract";
import { renderReduced, renderSketch } from "./export";
import { addShapes, clearBoard } from "./scene";
import { PathDouble, recordingContext } from "./tests/canvas";
import { box, line } from "./tests/shapes";

const canvasDouble = (bytesPerPixel: number) => {
  const { context, calls } = recordingContext();
  return {
    width: 0,
    height: 0,
    calls,
    getContext: () => context,
    toDataURL(type: string) {
      return `data:${type};base64,${btoa("a".repeat(this.width * this.height * bytesPerPixel))}`;
    },
  };
};

let canvases: ReturnType<typeof canvasDouble>[] = [];
let bytesPerPixel = 0.01;

beforeEach(() => {
  canvases = [];
  bytesPerPixel = 0.01;
  vi.stubGlobal("Path2D", PathDouble);
  vi.stubGlobal("window", { devicePixelRatio: 2 });
  vi.stubGlobal("document", {
    createElement: () => {
      const canvas = canvasDouble(bytesPerPixel);
      canvases.push(canvas);
      return canvas;
    },
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

const boardOf = (shape: Shape) => addShapes([], [shape], 100);
const paperOf = (index: number) => canvases[index]?.calls.find(({ name }) => name === "fillRect")?.fillStyle;
const transformOf = (index: number) => canvases[index]?.calls.filter(({ name }) => name === "setTransform").at(-1)?.args;

const render = (events: BoardEvent[]) => {
  const sketch = renderSketch(events, "dark");
  if (sketch === null) throw new Error("The board is empty");
  return sketch;
};

describe("sketch renders (W-31)", () => {
  it("draws the same crop twice, light for the model and in the board's theme for the student", () => {
    const events = boardOf(box("a", { x: 100, y: 50, w: 200, h: 100, color: "amber" }));
    const { model, display, events: kept } = render(events);

    expect(kept).toBe(events);
    expect(model).toMatchObject({ width: 496, height: 296, blob: { type: "image/png" } });
    expect(display).toMatchObject({ width: 496, height: 296 });
    expect(transformOf(0)).toEqual([2, 0, 0, 2, -152, -52]);
    expect(transformOf(1)).toEqual(transformOf(0));
    expect([paperOf(0), paperOf(1)]).toEqual(["#ffffff", "#2a241c"]);
    expect(canvases.map(({ calls }) => calls.at(-1)?.strokeStyle)).toEqual(["#8f5600", "#e6b04a", "#e6b04a"]);
  });

  it("draws the thumbnail at its own size, with strokes of at least 1.5 px that stay in the crop's proportions (W-6)", () => {
    const { thumbnail } = render(boardOf(line("a", { from: [0, 0], to: [812, 0] })));

    expect(thumbnail).toMatchObject({ width: 188, height: 100 });
    expect(transformOf(2)).toEqual([0.2, 0, 0, 0.2, expect.closeTo(12.8), expect.closeTo(50)]);
    expect(canvases[2]?.calls.at(-1)?.lineWidth).toBeCloseTo(15);
    expect(canvases[1]?.calls.at(-1)?.lineWidth).toBe(3.5);
  });

  it("limits the long edge to 1,536 px", () => {
    const { model } = render(boardOf(box("a", { w: 1_952, h: 4_952 })));
    expect(model).toMatchObject({ width: 614, height: 1_536 });
  });

  it("shrinks the model render until it is at most 1 MB", () => {
    bytesPerPixel = 1;
    const { model, display } = render(boardOf(box("a", { w: 1_952, h: 1_952 })));

    expect(canvases.map(({ width }) => width)).toEqual([1_536, 1_152, 864, 1_536, 188]);
    expect(model.width).toBe(864);
    expect(model.blob.size).toBeLessThanOrEqual(1_000_000);
    expect(display.width).toBe(1_536);
  });

  it("has nothing to draw for an empty board", () => {
    expect(renderSketch(clearBoard(boardOf(box("a")), 200), "dark")).toBeNull();
  });

  it("fails when the browser cannot encode", () => {
    vi.stubGlobal("document", {
      createElement: () => ({ ...canvasDouble(1), toDataURL: () => "data:," }),
    });
    expect(() => renderSketch(boardOf(box("a")), "dark")).toThrow("could not encode");
  });

  it("draws one light picture of at most 768 px for Live, and none of an empty board", () => {
    const reduced = renderReduced(boardOf(box("a", { x: 0, y: 0, w: 1_952, h: 452 })));
    expect(reduced).toMatchObject({ width: 768, height: 192 });
    expect(canvases).toHaveLength(1);
    expect(paperOf(0)).toBe("#ffffff");
    expect(renderReduced([])).toBeNull();
  });
});
