import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import type { AudioChunk } from "../capture";

type Processor = { process: (inputs: Float32Array[][]) => boolean };

const BLOCK_FRAMES = 128;
const WAV_HEADER_BYTES = 44;

export const FIXTURE_RATE = 16_000;

export const readFixture = (name: string): Float32Array => {
  const file = readFileSync(`tests/e2e/fixtures/${name}.wav`);
  return Float32Array.from({ length: (file.length - WAV_HEADER_BYTES) / 2 }, (_, index) =>
    file.readInt16LE(WAV_HEADER_BYTES + index * 2) / 0x8000);
};

export const repeat = (input: Float32Array, times: number): Float32Array =>
  Float32Array.from({ length: input.length * times }, (_, index) => input.at(index % input.length) ?? 0);

export const sine = (frequency: number, sampleRate: number, seconds: number): Float32Array =>
  Float32Array.from({ length: sampleRate * seconds }, (_, index) =>
    0.5 * Math.sin((2 * Math.PI * frequency * index) / sampleRate));

export const runWorklet = (input: Float32Array, sampleRate: number, firstFrame = 0): AudioChunk[] => {
  const chunks: AudioChunk[] = [];
  const processors: Processor[] = [];
  const scope = {
    Float32Array,
    sampleRate,
    currentFrame: firstFrame,
    AudioWorkletProcessor: class {
      port = { postMessage: (chunk: AudioChunk) => chunks.push(structuredClone(chunk)) };
    },
    registerProcessor: (_name: string, Capture: new () => Processor) => processors.push(new Capture()),
  };
  runInNewContext(readFileSync("public/worklets/pcm-capture.js", "utf8"), scope);
  for (let start = 0; start + BLOCK_FRAMES <= input.length; start += BLOCK_FRAMES) {
    scope.currentFrame = firstFrame + start;
    for (const processor of processors) processor.process([[input.subarray(start, start + BLOCK_FRAMES)]]);
  }
  return chunks;
};
