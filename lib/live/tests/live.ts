import { afterEach, beforeEach, vi } from "vitest";
import type { BoardEvent, ObserveRequest, Reaction } from "@/lib/inputs/contract";
import { startClock } from "@/lib/inputs/timeline";
import { createLiveSession } from "../liveSession";
import type { LiveWork } from "../liveWork";
import { type LiveState, OFF } from "../presence";

type Remark = Omit<Reaction, "seq">;
type Reply = Remark | "quiet";

const PNG = { data_url: "data:image/png;base64,iVBORw0KGgo=", width: 8, height: 8 };

export const HINT: Remark = { kind: "hint", text: "What pushes the block?", target: "a" };
export const ACKNOWLEDGEMENT: Remark = { kind: "acknowledge", text: "You drew an arrow.", target: "a" };

export const drawn = (id: string, t: number, x = 0): BoardEvent => ({
  t,
  op: "add",
  shape: { id, kind: "line", color: "ink", width: "medium", t0: t, t1: t, carried: false, from: [x, 0], to: [x + 40, 0] },
});
export const erased = (id: string, t: number): BoardEvent => ({ t, op: "remove", ids: [id], cause: "erase" });
export const said = (text: string, t1 = 0) => ({ id: text, t0: 0, t1, text });

export const eventStream = (event: string, data: object) => new Response(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

const respond = ({ seq }: ObserveRequest, reply: Reply) =>
  reply === "quiet" ? eventStream("quiet", { seq }) : eventStream("reaction", { seq, ...reply });

const answer = vi.fn<(request: ObserveRequest, signal: AbortSignal) => Promise<Response>>();

export const withLiveServer = () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", (_url: string, { body, signal }: { body: string; signal: AbortSignal }) => answer(JSON.parse(body), signal));
  });
  afterEach(() => {
    answer.mockReset();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
};

export const pass = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1_000);

export const setup = () => {
  const work: LiveWork = { events: [], speech: [] };
  let state: LiveState = OFF;
  const clock = startClock(0);
  const session = createLiveSession({
    openClock: () => clock,
    courseId: () => 102,
    readWork: () => ({ ...work }),
    draw: async (events) => (events.length === 0 ? null : PNG),
    replyingMs: () => 2_000,
    onChange: (next) => { state = next; },
  });
  const replyWith = (...replies: Reply[]) => {
    for (const reply of replies.slice(0, -1)) answer.mockImplementationOnce(async (request) => respond(request, reply));
    const last = replies.at(-1) ?? "quiet";
    answer.mockImplementation(async (request) => respond(request, last));
  };
  replyWith("quiet");
  return {
    session,
    answer,
    replyWith,
    read: () => state,
    requests: () => answer.mock.calls.map(([request]) => request),
    draw: (id: string) => { work.events = [...work.events, drawn(id, Math.round(performance.now() - clock.origin))]; },
    say: (text: string) => { work.speech = [...work.speech, said(text, Math.round(performance.now() - clock.origin))]; },
  };
};

export const follow = () => {
  const live = setup();
  live.session.toggle();
  live.draw("a");
  return live;
};
