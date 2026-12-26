import { type RefObject, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import type { ComposerHandle } from "@/components/chat/Composer";
import { useBoardSide } from "@/components/whiteboard/useBoardSide";
import type { BoardEvent, Sketch } from "@/lib/inputs/contract";
import { hasFinePointer } from "@/lib/inputs/dom/hasFinePointer";
import type { WorkDraft } from "@/lib/inputs/draft/workDraft";
import type { TurnClock } from "@/lib/inputs/timeline";
import { type BoardModule, loadBoard } from "./loadBoard";
import { useSketchPicture, useThemedSketch } from "./useSketchPicture";

type OpenBoard = { Board: BoardModule["Board"]; opening: number; clock: TurnClock };
type Removed = { sketch: Sketch | null; boardEvents: BoardEvent[] };

const NOTHING_TO_DRAW: BoardEvent[] = [];

export type SketchControls = ReturnType<typeof useSketch>;

/** The sketch of the turn being written: opening the board, what Done and Cancel leave, removing and undoing. */
export function useSketch(work: WorkDraft, composerRef: RefObject<ComposerHandle | null>) {
  const { sketch, boardEvents, tooLargeToStore } = useSyncExternalStore(work.subscribe, work.read);
  const [board, setBoard] = useState<OpenBoard | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [removed, setRemoved] = useState<Removed | null>(null);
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

  const openBoard = async () => {
    setLoading(true);
    const loaded = await loadBoard();
    setLoading(false);
    setLoadFailed(loaded === null);
    if (loaded === null) return;
    setRemoved(null);
    openings.current += 1;
    setBoard({ Board: loaded.Board, opening: openings.current, clock: work.openClock() });
  };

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
    canUndoRemoval: removed !== null && !attached && boardEvents.length === 0,
    buttonRef,
    tileRef,
    openBoard,
    open: (opener: HTMLElement) => {
      openerRef.current = opener;
      return openBoard();
    },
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
      flushSync(() => setBoard(null));
      openerRef.current?.focus();
    },
    attach: () => {
      if (picture.sketch !== null) work.setBoard({ sketch: picture.sketch });
      tileRef.current?.focus();
    },
    remove: () => {
      setRemoved({ sketch, boardEvents });
      work.setBoard({ sketch: null, boardEvents: [] });
      focusAfter(buttonRef);
    },
    undoRemoval: () => {
      if (removed === null) return;
      flushSync(() => {
        work.setBoard(removed);
        setRemoved(null);
      });
      focusAfter(removed.sketch === null ? buttonRef : tileRef);
    },
    forgetRemoved: (hadFocus: boolean) => {
      setRemoved(null);
      if (hadFocus) focusAfter(buttonRef);
    },
  };
}
