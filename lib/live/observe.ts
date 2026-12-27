import { authHeaders, loadStoredSession } from "@/app/lib/auth";
import { type BoardEvent, liveEventSchema, type ObserveRequest, type Reaction, type SketchImage } from "@/lib/inputs/contract";
import { toWork } from "@/lib/inputs/timeline";
import { readSseFrames } from "@/lib/sse";
import type { LiveWork } from "./liveWork";

export type DrawBoard = (events: BoardEvent[]) => Promise<SketchImage | null>;

type ObserverOptions = { courseId: () => number; draw: DrawBoard };
type Situation = Pick<ObserveRequest, "asked" | "impasse" | "recent_reactions">;
type Reply = Reaction | "quiet" | "failed";

const TIMEOUT_MS = 20_000;

const send = async (request: ObserveRequest, signal: AbortSignal): Promise<Reply> => {
  const response = await fetch("/api/live/observe", {
    method: "POST",
    headers: authHeaders(loadStoredSession()?.access_token, true),
    body: JSON.stringify(request),
    signal,
  });
  if (!response.ok || response.body === null) return "failed";
  for await (const { event, data } of readSseFrames(response.body)) {
    const reply = liveEventSchema.parse({ event, data: JSON.parse(data) });
    if (reply.event === "error") return "failed";
    if (reply.data.seq === request.seq) return reply.event === "quiet" ? "quiet" : reply.data;
  }
  return "failed";
};

/** One question to Hoot at a time; a newer one cancels it. */
export const createObserver = ({ courseId, draw }: ObserverOptions) => {
  let current: AbortController | null = null;
  let seq = 0;

  /** Any trouble, a reply that breaks the contract included, reads "failed". */
  const ask = async ({ events, speech }: LiveWork, situation: Situation & { seq: number }, signal: AbortSignal): Promise<Reply> => {
    try {
      const drawn = toWork(events, speech, await draw(events));
      return drawn.ok ? await send({ search_space_id: courseId(), ...situation, work: drawn.work }, signal) : "failed";
    } catch (error) {
      if (error instanceof Error) return "failed";
      throw error;
    }
  };

  return {
    isWaiting: () => current !== null,
    cancel: () => {
      current?.abort();
      current = null;
    },
    observe: async (work: LiveWork, situation: Situation): Promise<Reply | "cancelled"> => {
      current?.abort();
      const controller = new AbortController();
      current = controller;
      seq += 1;
      const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
      const reply = await ask(work, { ...situation, seq }, controller.signal);
      clearTimeout(timeout);
      if (current !== controller) return "cancelled";
      current = null;
      return reply;
    },
  };
};
