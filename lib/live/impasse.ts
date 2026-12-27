import type { BoardEvent, Shape } from "@/lib/inputs/contract";
import { type Box, boundsOf } from "@/lib/inputs/timeline";
import type { LiveWork } from "./liveWork";

type Region = { box: Box; erased: boolean; redrawn: number };

const WINDOW_MS = 60_000;
const REDRAWS = 3;
const NEAR = 24;

const SAYS_STUCK =
  /\b(i'?m|i am)( still| really| so| completely| totally)? (stuck|lost|confused)\b|\bi (don'?t|do not) (understand|get (it|this)|know (how|where|what to do))\b|\bi have no idea\b/i;

const overlap = (a: Box, b: Box): boolean =>
  a[0] <= b[2] + NEAR && b[0] <= a[2] + NEAR && a[1] <= b[3] + NEAR && b[1] <= a[3] + NEAR;

const keepsRedrawing = (events: BoardEvent[], since: number): boolean => {
  const shapes = new Map<string, Shape>();
  const regions: Region[] = [];
  const near = (box: Box) => regions.find((region) => overlap(region.box, box));

  for (const event of events) {
    if (event.op === "update") shapes.set(event.id, event.shape);
    if (event.op === "add") {
      shapes.set(event.shape.id, event.shape);
      const region = near(boundsOf([event.shape]));
      if (region?.erased) {
        region.erased = false;
        region.redrawn += 1;
      }
    }
    if (event.op === "remove" && event.cause === "erase" && event.t >= since) {
      const box = boundsOf([...shapes.values()].filter(({ id }) => event.ids.includes(id)));
      const region = near(box);
      if (region === undefined) regions.push({ box, erased: true, redrawn: 0 });
      else region.erased = true;
    }
  }
  return regions.some(({ redrawn }) => redrawn >= REDRAWS);
};

export const showsImpasse = ({ events, speech }: LiveWork, now: number): boolean => {
  const since = now - WINDOW_MS;
  return (
    speech.some(({ t1, text }) => t1 >= since && SAYS_STUCK.test(text.replaceAll("’", "'"))) || keepsRedrawing(events, since)
  );
};
