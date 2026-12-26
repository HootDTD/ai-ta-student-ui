import type { Context2D } from "../render";

type Call = { name: string; args: unknown[]; fillStyle: unknown; strokeStyle: unknown; lineWidth: number; font: string };

export class PathDouble {
  readonly calls: { name: string; args: number[] }[] = [];
  moveTo(...args: number[]) { this.calls.push({ name: "moveTo", args }); }
  quadraticCurveTo(...args: number[]) { this.calls.push({ name: "quadraticCurveTo", args }); }
  arc(...args: number[]) { this.calls.push({ name: "arc", args }); }
  closePath() { this.calls.push({ name: "closePath", args: [] }); }
}

export const recordingContext = () => {
  const calls: Call[] = [];
  const record = (name: string) => (...args: unknown[]) => {
    const { fillStyle, strokeStyle, lineWidth, font } = context;
    calls.push({ name, args, fillStyle, strokeStyle, lineWidth, font });
  };
  const context: Context2D = {
    fillStyle: "", strokeStyle: "", lineWidth: 1, lineCap: "butt", lineJoin: "miter", font: "", textBaseline: "alphabetic",
    beginPath: record("beginPath"),
    ellipse: record("ellipse"),
    fill: record("fill"),
    fillRect: record("fillRect"),
    fillText: record("fillText"),
    lineTo: record("lineTo"),
    moveTo: record("moveTo"),
    setTransform: record("setTransform"),
    stroke: record("stroke"),
  };
  return { context, calls };
};
