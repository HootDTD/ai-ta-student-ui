import type { BoardEvent, Sketch, SpeechItem } from "@/lib/inputs/contract";
import type { FailureNotice } from "@/lib/inputs/failures";
import { type TurnClock, lastTime, startClock } from "@/lib/inputs/timeline";
import * as dictation from "./dictation";
import type { SpokenText } from "./dictation";
import { createDraftWriter, readDraft } from "./draftStore";

export type BoardDraft = {
  /** The board log as it stands, attached or not. */
  boardEvents: BoardEvent[];
  /** The sketch as of the last Done: what the turn carries. */
  sketch: Sketch | null;
};

/** What was typed, said and drawn. */
export type WrittenTurn = BoardDraft & SpokenText;

type WorkState = BoardDraft & {
  /** What Remove took away, while it can still be undone. */
  removed: BoardDraft | null;
  /** Why this draft is back in the composer, until its sketch changes or nothing of its work is left. */
  returned: FailureNotice | null;
  /** The tab has no room for this draft, so a reload would lose its latest part. */
  tooLargeToStore: boolean;
};

export const EMPTY_TURN: WrittenTurn = { text: "", phrases: [], segments: [], boardEvents: [], sketch: null };

const EMPTY_BOARD: BoardDraft = { boardEvents: [], sketch: null };
const EMPTY: WorkState = { ...EMPTY_BOARD, removed: null, returned: null, tooLargeToStore: false };

/** The turn being written, apart from its photos. A store rather than React state, so a stroke or a phrase
 *  renders the composer and never the transcript. */
export const createWorkDraft = () => {
  const listeners = new Set<() => void>();
  const replacedListeners = new Set<() => void>();
  let state = EMPTY;
  let written = dictation.stateOf(EMPTY_TURN);
  let clock: TurnClock | null = null;
  let writer: ReturnType<typeof createDraftWriter> | null = null;

  const change = (fields: Partial<WorkState>) => {
    state = { ...state, ...fields };
    listeners.forEach((listener) => listener());
  };

  const write = (next: dictation.DraftState) => {
    if (next === written) return;
    written = next;
    const isWorkGone = state.sketch === null && next.draft.segments.length === 0;
    change(isWorkGone ? { returned: null } : {});
    writer?.schedule();
  };

  /** Changes the text from code. Returns where a caret in the text field belongs afterwards. */
  const rewrite = (next: dictation.DraftState) => {
    const before = written;
    write(next);
    return (caret: number) => dictation.moveCaret(caret, before, next);
  };

  const setBoard = (board: Partial<BoardDraft>) => {
    change({ ...board, removed: null, returned: null });
    writer?.schedule();
  };

  /** Replaces the draft, on a new clock. */
  const load = ({ text, phrases, segments, boardEvents, sketch }: WrittenTurn, returned: FailureNotice | null = null) => {
    replacedListeners.forEach((listener) => listener());
    write(dictation.stateOf({ text, phrases, segments }));
    clock = null;
    setBoard({ boardEvents, sketch });
    change({ returned });
  };

  return {
    /** The composer's text: it is mirrored here so that it survives the composer, and spoken phrases follow each edit. */
    text: {
      get current() {
        return written.draft.text;
      },
      set current(next: string) {
        write(dictation.editText(written, next));
      },
    },
    read: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    turn: (): WrittenTurn => ({ ...written.draft, boardEvents: state.boardEvents, sketch: state.sketch }),
    setBoard,
    remove: () => {
      const { boardEvents, sketch } = state;
      setBoard(EMPTY_BOARD);
      change({ removed: { boardEvents, sketch } });
    },
    undoRemoval: () => {
      if (state.removed !== null) setBoard(state.removed);
    },
    forgetRemoved: () => change({ removed: null }),
    /** Phrases go to `caret` from now on, or to the end when it is null. */
    startSpeech: (caret: number | null) => write(dictation.startSpeech(written, caret)),
    addPhrase: (phrase: SpeechItem) => rewrite(dictation.addPhrase(written, phrase)),
    startComposition: () => write(dictation.startComposition(written)),
    endComposition: (text: string) => rewrite(dictation.endComposition(dictation.editText(written, text))),
    /** Takes back the last phrase, or returns null when the student has typed since. */
    undoLastPhrase: () => {
      const undone = dictation.undoLastPhrase(written);
      return undone === written ? null : rewrite(undone);
    },
    openClock: (): TurnClock => {
      clock ??= startClock(lastTime(state.boardEvents, written.draft.segments));
      return clock;
    },
    /** Whether the student has begun a draft: text, ink, or a board or microphone that was opened. */
    isBegun: () => clock !== null || state.boardEvents.length > 0 || written.draft.text.trim() !== "",
    load,
    /** Called before the draft is replaced: what was still being said belongs to the old one. */
    onReplaced: (listener: () => void) => {
      replacedListeners.add(listener);
      return () => {
        replacedListeners.delete(listener);
      };
    },
    clear: () => {
      load(EMPTY_TURN);
      writer?.flush();
    },
    flush: () => writer?.flush(),
    /** Brings back what the tab kept, then keeps it up to date. */
    keepIn: (storage: Storage) => {
      const stored = readDraft(storage);
      if (stored !== null) {
        const { boardEvents, ...draft } = stored;
        written = dictation.stateOf(draft);
        change({ boardEvents });
      }
      writer = createDraftWriter(
        storage,
        () => ({ ...written.draft, boardEvents: state.boardEvents }),
        (tooLargeToStore) => change({ tooLargeToStore }),
      );
    },
  };
};

export type WorkDraft = ReturnType<typeof createWorkDraft>;
