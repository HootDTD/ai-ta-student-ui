import { describe, expect, it } from "vitest";
import { toBase64Pcm16 } from "./pcm";

const decode = (base64: string) => {
  const bytes = Buffer.from(base64, "base64");
  return Array.from({ length: bytes.length / 2 }, (_, index) => bytes.readInt16LE(index * 2) / 0x7fff);
};

describe("toBase64Pcm16", () => {
  it("round trips a chunk within half a quantisation step", () => {
    const samples = Float32Array.from({ length: 2_400 }, (_, index) => Math.sin(index / 7));
    const decoded = decode(toBase64Pcm16(samples));

    expect(decoded).toHaveLength(samples.length);
    decoded.forEach((value, index) => {
      expect(Math.abs(value - (samples.at(index) ?? Number.NaN))).toBeLessThanOrEqual(0.5 / 0x7fff + 1e-7);
    });
  });

  it("writes little-endian samples and clips what is out of range", () => {
    expect(Buffer.from(toBase64Pcm16(Float32Array.of(0, 1, -1, 2, -2)), "base64").toString("hex")).toBe("0000ff7f0180ff7f0180");
  });
});
