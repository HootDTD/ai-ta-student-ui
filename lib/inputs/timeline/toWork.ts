import { limits } from "@/lib/inputs/contract";
import type { BoardEvent, InkItem, SketchImage, SpeechItem, Work } from "@/lib/inputs/contract";
import { type Box, renderCrop, shapeBounds } from "./bounds";
import { foldLog, visibleShapes } from "./log";
import { mergeToLimit } from "./mergeSpeech";

type ToWorkResult = { ok: true; work: Work } | { ok: false; reason: "too_many_shapes" };

const MISSTROKE_MS = 1_000;

const wireTime = (t: number) => Math.min(t, limits.timeMs);

const wireFraction = (value: number, start: number, end: number) =>
  Number(Math.min(1, Math.max(0, (value - start) / (end - start))).toFixed(3));

const normalise = ([x0, y0, x1, y1]: Box, crop: Box): InkItem["bbox"] => [
  wireFraction(x0, crop[0], crop[2]),
  wireFraction(y0, crop[1], crop[3]),
  wireFraction(x1, crop[0], crop[2]),
  wireFraction(y1, crop[1], crop[3]),
];

const toInk = (events: BoardEvent[], crop: Box): InkItem[] =>
  foldLog(events)
    .filter(({ addedAt, removal }) => removal?.cause !== "undo" || removal.t - addedAt >= MISSTROKE_MS)
    .sort((a, b) => a.shape.t0 - b.shape.t0)
    .map(({ shape, removal }) => ({
      id: shape.id,
      t0: wireTime(shape.t0),
      t1: wireTime(shape.t1),
      kind: shape.kind,
      color: shape.color,
      bbox: normalise(shapeBounds(shape), crop),
      text: shape.kind === "text" ? shape.text : null,
      removed_at: removal === null ? null : wireTime(removal.t),
      carried: shape.carried,
    }));

const toSpeech = (segments: SpeechItem[]): SpeechItem[] =>
  mergeToLimit(segments.filter(({ text }) => text.trim() !== "").sort((a, b) => a.t0 - b.t0)).map((segment) => ({
    ...segment,
    t0: wireTime(segment.t0),
    t1: wireTime(segment.t1),
  }));

export const toWork = (
  events: BoardEvent[],
  segments: SpeechItem[],
  modelRender: SketchImage | null,
): ToWorkResult => {
  const crop = modelRender === null ? null : renderCrop(visibleShapes(events));
  const ink = crop === null ? [] : toInk(events, crop);
  if (ink.length > limits.inkItems) return { ok: false, reason: "too_many_shapes" };
  return { ok: true, work: { sketch: modelRender, speech: toSpeech(segments), ink, confirmed_reading: null } };
};
