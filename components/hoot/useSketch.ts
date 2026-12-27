import { type Ref, type RefObject, useImperativeHandle, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import type { ComposerHandle } from "@/components/chat/Composer";
import { useBoardSide } from "@/components/whiteboard/useBoardSide";
import type { BoardEvent, Sketch } from "@/lib/inputs/contract";
import { hasFinePointer } from "@/lib/inputs/dom/hasFinePointer";
import type { BoardDraft, WorkDraft } from "@/lib/inputs/draft/workDraft";
import type { TurnClock } from "@/lib/inputs/timeline";
import { type BoardModule, loadBoard } from "./loadBoard";
import { useSketchPicture, useThemedSketch } from "./useSketchPicture";

type OpenBoard = { Board: BoardModule["Board"]; opening: number; clock: TurnClock };

/** What the page may ask of the composer's sketch. */
export type SketchHandle = {
  open: (opener: HTMLElement) => Promise<void>;
  /** Focus where writing goes on after a draft was put into the composer. */
  focusDraft: () => void;
  /** Focus back in the composer, without raising the on-screen keyboard. */
  focusComposer: () => void;
};

/** "Continue sketch" opened the board, and nothing was drawn on it since. */
const isOnlyCarried = ({ sketch, boardEvents }: BoardDraft) =>
  sketch === null && boardEvents.every((event) => event.op === "add" && event.shape.carried);

const NOTHING_TO_DRAW: BoardEvent[] = [];

export type SketchControls = ReturnType<typeof useSketch>;

/** The sketch of the turn being written: opening the board, what Done and Cancel leave, removing and undoing. */
export function useSketch(ref: Ref<SketchHandle>, work: WorkDraft, composerRef: RefObject<ComposerHandle | null>) {
  const { sketch, boardEvents, tooLargeToStore, removed, returned } = useSyncExternalStore(work.subscribe, work.read);
  const [board, setBoard] = useState<OpenBoard | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const openings = useRef(0);
  const openerRef = useRef<HTMLElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tileRef = useRef<HTMLButtonElement>(null);
  const attached = sketch !== null;
  const side = useBoardSide();
  const picture = useSketchPicture(attached ? NOTHING_TO_DRAW : boardEvents, side, board !== null);
  useThemedSketch(sketch, side, (redrawn) => work.setBoard({ sketch: redrawn }));

  // In the text field a finger would raise the on-screen keyboard over the sketch.
  const focusAfter = (touchTarget: RefObject<HTMLElement | null>) => {
    if (hasFinePointer()) composerRef.current?.focus();
    else touchTarget.current?.focus();
  };

  const focusDraft = () => {
    if (work.read().sketch === null) composerRef.current?.focus();
    else focusAfter(tileRef);
  };

  const open = (opener: HTMLElement) => {
    openerRef.current = opener;
    return openBoard();
  };

  const openBoard = async () => {
    setLoading(true);
    const loaded = await loadBoard();
    setLoading(false);
    setLoadFailed(loaded === null);
    if (loaded === null) return;
    openings.current += 1;
    setBoard({ Board: loaded.Board, opening: openings.current, clock: work.openClock() });
  };

  const focusComposer = () => focusAfter(buttonRef);

  useImperativeHandle(ref, () => ({ open, focusDraft, focusComposer }));

  return {
    board,
    boardEvents,
    loading,
    loadFailed,
    picture,
    tooLargeToStore,
    attached,
    edited: attached && boardEvents !== sketch.events,
    shown: sketch ?? picture.sketch,
    canUndoRemoval: removed !== null,
    returned,
    buttonRef,
    tileRef,
    openBoard,
    focusComposer,
    open,
    keepEvents: (events: BoardEvent[]) => work.setBoard({ boardEvents: events }),
    finish: (finished: Sketch) => {
      flushSync(() => {
        work.setBoard({ sketch: finished, boardEvents: finished.events });
        setBoard(null);
      });
      focusAfter(tileRef);
    },
    // Safari does not focus a pressed button, so the opener is focused here and not left to the dialog.
    cancel: () => {
      flushSync(() => {
        if (isOnlyCarried(work.read())) work.setBoard({ boardEvents: [] });
        setBoard(null);
      });
      openerRef.current?.focus();
    },
    attach: () => {
      if (picture.sketch !== null) work.setBoard({ sketch: picture.sketch });
      tileRef.current?.focus();
    },
    remove: () => {
      work.remove();
      focusAfter(buttonRef);
    },
    undoRemoval: () => {
      flushSync(work.undoRemoval);
      focusAfter(work.read().sketch === null ? buttonRef : tileRef);
    },
    forgetRemoved: (hadFocus: boolean) => {
      work.forgetRemoved();
      if (hadFocus) focusAfter(buttonRef);
    },
  };
}
