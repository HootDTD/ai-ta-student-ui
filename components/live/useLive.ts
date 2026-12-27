import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { loadBoard } from "@/components/hoot/loadBoard";
import type { BoardEvent } from "@/lib/inputs/contract";
import { useLatest } from "@/lib/inputs/dom/useLatest";
import { toSpeech } from "@/lib/inputs/draft/speech";
import type { WorkDraft } from "@/lib/inputs/draft/workDraft";
import { createLiveSession } from "@/lib/live/liveSession";
import { hasWork, type LiveWork } from "@/lib/live/liveWork";
import { acceptNotice, isNoticeAccepted } from "@/lib/live/notice";
import { OFF } from "@/lib/live/presence";

const REPLYING_MS = 2_000;
const REPLYING_STILL_MS = 4_000;

const workOf = (work: WorkDraft): LiveWork => ({ events: work.read().boardEvents, speech: toSpeech(work.turn()) });

const drawReduced = async (events: BoardEvent[]) => {
  if (events.length === 0) return null;
  const board = await loadBoard();
  if (board === null) throw new Error("The whiteboard could not be loaded");
  return board.renderReduced(events);
};

export type LiveController = ReturnType<typeof useLive>;

/** Hoot following the draft in `work`. Ends when the draft is sent or replaced, and when the composer goes. */
export function useLive(work: WorkDraft, courseId: number | null, speaking: boolean) {
  const isStill = useReducedMotion();
  const latest = useLatest({ courseId, isStill });
  const [state, setState] = useState(OFF);
  const [asking, setAsking] = useState(false);
  const [session] = useState(() =>
    createLiveSession({
      openClock: work.openClock,
      readWork: () => workOf(work),
      courseId: () => {
        if (latest.current.courseId === null) throw new Error("Hoot followed without a course");
        return latest.current.courseId;
      },
      draw: drawReduced,
      replyingMs: () => (latest.current.isStill ? REPLYING_STILL_MS : REPLYING_MS),
      onChange: setState,
    }),
  );
  const isAnythingThere = () => hasWork(workOf(work));
  const anythingThere = useSyncExternalStore(work.subscribe, isAnythingThere, isAnythingThere);

  useEffect(() => session.setActive("speaking", speaking), [session, speaking]);
  useEffect(() => {
    const unsubscribe = work.onReplaced(session.reset);
    return () => {
      unsubscribe();
      session.reset();
    };
  }, [work, session]);

  return {
    ...state,
    offered: courseId !== null,
    outlined: state.presence === "replying" ? (state.remark?.target ?? null) : null,
    canAsk: anythingThere && state.presence !== "thinking",
    asking,
    press: () => {
      if (state.presence !== "off" || isNoticeAccepted()) session.toggle();
      else setAsking(true);
    },
    accept: () => {
      acceptNotice();
      setAsking(false);
      session.toggle();
    },
    decline: () => setAsking(false),
    ask: session.ask,
    dismiss: session.dismiss,
    setDrawing: useCallback((drawing: boolean) => session.setActive("drawing", drawing), [session]),
  };
}
