import type { BoardEvent, Sketch } from "@/lib/inputs/contract";
import { type TurnClock, lastTime, startClock } from "@/lib/inputs/timeline";
import { createDraftWriter, readDraft } from "./draftStore";

type WorkState = {
  /** The board log as it stands, attached or not. */
  boardEvents: BoardEvent[];
  /** The sketch as of the last Done: what the turn carries. */
  sketch: Sketch | null;
  /** The tab has no room for this draft, so a reload would lose its latest part. */
  tooLargeToStore: boolean;
};

const EMPTY: WorkState = { boardEvents: [], sketch: null, tooLargeToStore: false };

/** The drawn part of the turn being written, and the text that goes with it. A store rather than React state,
 *  so a stroke renders the composer and never the transcript. */
export const createWorkDraft = () => {
  const text = { current: "" };
  const listeners = new Set<() => void>();
  let state = EMPTY;
  let clock: TurnClock | null = null;
  let writer: ReturnType<typeof createDraftWriter> | null = null;

  const change = (fields: Partial<WorkState>) => {
    state = { ...state, ...fields };
    listeners.forEach((listener) => listener());
  };

  return {
    /** The composer's text: it is mirrored here so that it survives the composer. */
    text,
    read: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setBoard: (board: Partial<Pick<WorkState, "boardEvents" | "sketch">>) => {
      change(board);
      writer?.schedule();
    },
    openClock: (): TurnClock => {
      clock ??= startClock(lastTime(state.boardEvents, []));
      return clock;
    },
    clear: () => {
      text.current = "";
      clock = null;
      change({ boardEvents: [], sketch: null });
      writer?.flush();
    },
    /** Puts back a turn that was not answered, unless the student has begun another. Says whether it did. */
    restore: (sentText: string, board: Pick<WorkState, "boardEvents" | "sketch">): boolean => {
      if (clock !== null || state.boardEvents.length > 0 || text.current.trim() !== "") return false;
      text.current = sentText;
      change(board);
      writer?.schedule();
      return true;
    },
    /** Brings back what the tab kept, then keeps it up to date. Returns the store that `flush`es on leaving. */
    keepIn: (storage: Storage) => {
      const stored = readDraft(storage);
      if (stored !== null) {
        text.current = stored.text;
        change({ boardEvents: stored.boardEvents });
      }
      writer = createDraftWriter(
        storage,
        () => ({ text: text.current, boardEvents: state.boardEvents }),
        (tooLargeToStore) => change({ tooLargeToStore }),
      );
      return writer;
    },
  };
};

export type WorkDraft = ReturnType<typeof createWorkDraft>;
