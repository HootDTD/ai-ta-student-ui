import type { Reaction } from "@/lib/inputs/contract";
import { now, type TurnClock } from "@/lib/inputs/timeline";
import { type LiveWork, versionOf } from "./liveWork";
import { createObserver, type DrawBoard } from "./observe";
import { decide } from "./policy";
import { createPresence, type LiveState, OFF } from "./presence";

type Activity = "drawing" | "speaking";

type SessionOptions = {
  openClock: () => TurnClock;
  readWork: () => LiveWork;
  courseId: () => number;
  draw: DrawBoard;
  replyingMs: () => number;
  onChange: (state: LiveState) => void;
};

type Turn = { requests: number; told: string[]; observed: string; requestedAt: number; hintedAt: number };

const CHECK_MS = 250;
const REQUESTS_PER_TURN = 60;

const NEW_TURN: Turn = { requests: 0, told: [], observed: "", requestedAt: -Infinity, hintedAt: -Infinity };

/** Hoot following one turn: asks at a boundary, shows what comes back, and stops at the first failure. */
export const createLiveSession = ({ openClock, readWork, courseId, draw, replyingMs, onChange }: SessionOptions) => {
  const observer = createObserver({ courseId, draw });
  const { read, change, show } = createPresence(replyingMs, onChange);
  const activities = new Set<Activity>();
  const time = () => now(openClock());
  let turn = NEW_TURN;
  let quietSince: number | null = null;
  let held: Reaction | null = null;
  let checking: ReturnType<typeof setInterval> | undefined;

  const halt = (next: LiveState) => {
    observer.cancel();
    clearInterval(checking);
    held = null;
    change(next);
  };

  const fail = () => halt({ ...OFF, failed: true });

  const consult = async (asked: boolean, impasse: boolean) => {
    if (turn.requests === REQUESTS_PER_TURN) return fail();
    turn = { ...turn, requests: turn.requests + 1, requestedAt: time() };
    const work = readWork();
    const reply = await observer.observe(work, { asked, impasse, recent_reactions: turn.told });
    if (reply === "cancelled") return;
    if (reply === "failed") return fail();
    turn = { ...turn, observed: versionOf(work) };
    if (reply === "quiet") return change({ presence: "following" });
    turn = { ...turn, told: [...turn.told, reply.text], hintedAt: reply.kind === "hint" ? time() : turn.hintedAt };
    if (activities.size > 0) held = reply;
    else show(reply);
  };

  const check = () => {
    if (observer.isWaiting()) return;
    const isHintOpen = read().remark?.kind === "hint";
    const decision = decide({ ...turn, now: time(), quietSince, isHintOpen, work: readWork() });
    if (decision.do === "consult") void consult(false, decision.impasse);
  };

  return {
    toggle: () => {
      if (read().presence !== "off") return halt(OFF);
      quietSince = activities.size > 0 ? null : time();
      change({ presence: "following", failed: false });
      checking = setInterval(check, CHECK_MS);
    },
    ask: () => {
      held = null;
      change({ presence: "thinking" });
      void consult(true, false);
    },
    dismiss: () => change({ remark: null }),
    setActive: (activity: Activity, isActive: boolean) => {
      const wasQuiet = activities.size === 0;
      if (isActive) activities.add(activity);
      else activities.delete(activity);
      if (read().presence === "off") return;
      if (activities.size === 0) {
        quietSince = time();
        if (held !== null) show(held);
        held = null;
        return;
      }
      quietSince = null;
      if (!wasQuiet) return;
      observer.cancel();
      if (read().presence === "thinking") change({ presence: "following" });
    },
    reset: () => {
      halt(OFF);
      turn = NEW_TURN;
    },
  };
};
