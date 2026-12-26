import type { ConfirmedReading, Sketch, Work } from "@/lib/inputs/contract";
import { toDataUrl } from "@/lib/inputs/dom/dataUrl";
import { toWork } from "@/lib/inputs/timeline";

/** The `work` of a turn, or null when the sketch has more shapes than a turn may carry. */
export const sketchToWork = async ({ events, model }: Sketch, confirmed: ConfirmedReading | null): Promise<Work | null> => {
  const render = { data_url: await toDataUrl(model.blob), width: model.width, height: model.height };
  const result = toWork(events, [], render);
  return result.ok ? { ...result.work, confirmed_reading: confirmed } : null;
};
