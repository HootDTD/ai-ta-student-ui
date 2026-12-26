import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { drawBoard, drawShape, measureText } from "./render";
import { PathDouble, recordingContext } from "./tests/canvas";
import { box, ink, line, text } from "./tests/shapes";

beforeEach(() => { vi.stubGlobal("Path2D", PathDouble); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("render", () => {
  it("fills the paper, then draws in board units under the view", () => {
    const { context, calls } = recordingContext();
    drawBoard(context, [box("a")], { side: "dark", view: { origin: [-24, 10], scale: 2 }, width: 300, height: 200 });

    expect(calls.slice(0, 3)).toMatchObject([
      { name: "setTransform", args: [1, 0, 0, 1, 0, 0] },
      { name: "fillRect", args: [0, 0, 300, 200], fillStyle: "#2a241c" },
      { name: "setTransform", args: [2, 0, 0, 2, 48, -20] },
    ]);
    expect(calls.at(-1)).toMatchObject({ name: "stroke", strokeStyle: "#ece3d2", lineWidth: 3.5 });
  });

  it("draws every kind of shape in its own colour", () => {
    const { context, calls } = recordingContext();
    const shapes = [
      ink("a", [[0, 0, 0.5, 0], [9, 9, 0.5, 8]], { color: "blue" }),
      box("b", { color: "red" }),
      box("c", { kind: "ellipse", color: "green" }),
      line("d", { color: "amber" }),
      line("e", { kind: "arrow", color: "violet", width: "bold" }),
      text("f", { color: "grey", text: "a\nb" }),
    ];
    shapes.forEach((shape) => drawShape(context, shape, "model"));

    const painted = calls.filter(({ name }) => ["fill", "stroke", "fillText"].includes(name));
    expect(painted.map(({ name, fillStyle, strokeStyle }) => [name, name === "stroke" ? strokeStyle : fillStyle])).toEqual([
      ["fill", "#0b63ce"],
      ["stroke", "#c62828"],
      ["stroke", "#1b7a36"],
      ["stroke", "#8f5600"],
      ["stroke", "#7a3fd1"],
      ["fillText", "#6b6b6b"],
      ["fillText", "#6b6b6b"],
    ]);
    expect(calls.find(({ name }) => name === "ellipse")?.args).toEqual([50, 30, 50, 30, 0, 0, 2 * Math.PI]);
  });

  it("thickens strokes that are thinner than asked, ink around its outline, and leaves others alone", () => {
    const { context, calls } = recordingContext();
    const shapes = [ink("a", [[0, 0, 0.5, 0], [9, 9, 0.5, 8]]), line("b"), line("c", { width: "bold" })];
    drawBoard(context, shapes, { side: "dark", view: { origin: [0, 0], scale: 1 }, width: 10, height: 10 }, 5);

    const painted = calls.filter(({ name }) => ["fill", "stroke"].includes(name));
    expect(painted.map(({ name }) => name)).toEqual(["fill", "stroke", "stroke", "stroke"]);
    expect(painted.slice(1).map(({ lineWidth }) => lineWidth)).toEqual([1.5, 5, 6]);
  });

  it("measures text as it is drawn", () => {
    const { context, calls } = recordingContext();
    const measuring = { font: "", measureText: (content: string) => ({ width: content.length * 10 }) };
    expect(measureText(measuring, "ab\nabcd", 20)).toEqual({ w: 40, h: 48 });

    drawShape(context, text("a", { text: "ab\nabcd", y: 100, h: 48 }), "dark");
    expect(calls).toMatchObject([
      { name: "fillText", args: ["ab", 0, 112], font: measuring.font },
      { name: "fillText", args: ["abcd", 0, 136], font: measuring.font },
    ]);
  });
});
