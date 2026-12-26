import type { ConfirmedReading, Sketch, SketchImage, Work } from "@/lib/inputs/contract";
import { toDataUrl } from "@/lib/inputs/dom/dataUrl";
import { toWork } from "@/lib/inputs/timeline";
import { toSpeech } from "./speech";
import type { WrittenTurn } from "./workDraft";

const toSketchImage = async ({ model }: Sketch): Promise<SketchImage> => ({
  data_url: await toDataUrl(model.blob),
  width: model.width,
  height: model.height,
});

/** The `work` of a drawn or spoken turn, or null when its sketch has more shapes than a turn may carry. */
export const turnToWork = async (turn: WrittenTurn, confirmed: ConfirmedReading | null): Promise<Work | null> => {
  const { sketch } = turn;
  const result = toWork(sketch?.events ?? [], toSpeech(turn), sketch && (await toSketchImage(sketch)));
  return result.ok ? { ...result.work, confirmed_reading: confirmed } : null;
};
