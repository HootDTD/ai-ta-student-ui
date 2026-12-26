import type { BoardEvent, Sketch } from "@/lib/inputs/contract";
import type { FailureNotice } from "@/lib/inputs/failures";
import { type TurnClock, lastTime, startClock } from "@/lib/inputs/timeline";
import { createDraftWriter, readDraft } from "./draftStore";

export type BoardDraft = {
  /** The board log as it stands, attached or not. */
  boardEvents: BoardEvent[];
  /** The sketch as of the last Done: what the turn carries. */
  sketch: Sketch | null;
};

type WorkState = BoardDraft & {
  /** What Remove took away, while it can still be undone. */
  removed: BoardDraft | null;
  /** Why this draft is back in the composer, until its sketch changes. */
  returned: FailureNotice | null;
  /** The tab has no room for this draft, so a reload would lose its latest part. */
  tooLargeToStore: boolean;
};

const NOTHING: BoardDraft = { boardEvents: [], sketch: null };
const EMPTY: WorkState = { ...NOTHING, removed: null, returned: null, tooLargeToStore: false };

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

  const setBoard = (board: Partial<BoardDraft>) => {
    change({ ...board, removed: null, returned: null });
    writer?.schedule();
  };

  const load = ({ text: nextText, boardEvents, sketch }: BoardDraft & { text: string }, returned: FailureNotice | null = null) => {
    text.current = nextText;
    clock = null;
    setBoard({ boardEvents, sketch });
    change({ returned });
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
    setBoard,
    remove: () => {
      const { boardEvents, sketch } = state;
      setBoard(NOTHING);
      change({ removed: { boardEvents, sketch } });
    },
    undoRemoval: () => {
      if (state.removed !== null) setBoard(state.removed);
    },
    forgetRemoved: () => change({ removed: null }),
    openClock: (): TurnClock => {
      clock ??= startClock(lastTime(state.boardEvents, []));
      return clock;
    },
    /** Whether the student has begun a draft: text, ink, or a board that was opened. */
    isBegun: () => clock !== null || state.boardEvents.length > 0 || text.current.trim() !== "",
    /** Replaces the draft, on a new clock. */
    load,
    clear: () => {
      load({ ...NOTHING, text: "" });
      writer?.flush();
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
