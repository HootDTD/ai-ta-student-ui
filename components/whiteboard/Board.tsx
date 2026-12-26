"use client";
import { type MouseEvent, type ReactNode, useRef } from "react";
import type { BoardEvent, Sketch } from "@/lib/inputs/contract";
import type { TurnClock } from "@/lib/inputs/timeline";
import { BoardCanvas } from "./BoardCanvas";
import { BoardDialog } from "./BoardDialog";
import { BoardFloating } from "./BoardFloating";
import { BoardMoreMenu } from "./BoardMoreMenu";
import { BoardPencilChip } from "./BoardPencilChip";
import { BoardToolStrip } from "./BoardToolStrip";
import { BoardTopBar } from "./BoardTopBar";
import { BoardUndoRedo } from "./BoardUndoRedo";
import { BoardZoomChip } from "./BoardZoomChip";
import { focusCanvas } from "./focusCanvas";
import { useBoard } from "./useBoard";
import { useBoardSide } from "./useBoardSide";
import { useFinish } from "./useFinish";
import { useNarrow } from "./useNarrow";

export type BoardProps = {
  clock: TurnClock;
  initial: BoardEvent[];
  attached: boolean;
  /** Talk and the voice bar, where speech is offered. */
  speech?: ReactNode;
  onEvents: (events: BoardEvent[]) => void;
  onDone: (sketch: Sketch) => void;
  /** Also Back and any close the platform makes. A stroke in progress is reported to `onEvents` first. */
  onCancel: () => void;
};

/** The whiteboard as a modal. `initial` and `clock` are read once; the owner unmounts it after `onDone` or `onCancel`. */
export function Board({ clock, initial, attached, speech, onEvents, onDone, onCancel }: BoardProps) {
  const board = useBoard({ clock, initial, onEvents });
  const { engine, events, shapes, strokeActive, editing } = board;
  const narrow = useNarrow();
  const rootRef = useRef<HTMLDivElement>(null);
  const clearRef = useRef<HTMLDivElement>(null);
  const { finish, failedOn, dismissFailure } = useFinish(engine, useBoardSide(), onDone);

  const cancel = () => {
    engine.settle();
    onCancel();
  };
  const returnToCanvas = ({ detail }: MouseEvent) => {
    if (detail > 0) focusCanvas(rootRef.current);
  };
  const dismissNotice = () => {
    dismissFailure();
    focusCanvas(rootRef.current);
  };

  return (
    <BoardDialog label="Whiteboard" layout="window" onDismiss={cancel}>
      <div ref={rootRef} className="board">
        <div onClick={returnToCanvas}>
          <BoardTopBar
            attached={attached}
            isEmpty={shapes.length === 0 && !editing?.text.trim()}
            history={narrow && <BoardUndoRedo {...board} />}
            more={<BoardMoreMenu {...board} />}
            onCancel={cancel}
            onDone={finish}
          />
        </div>
        <div className="board__paper">
          <BoardCanvas engine={engine} rootRef={rootRef} clearRef={clearRef} onDone={finish} />
          {events.length === 0 && !strokeActive && editing === null && <p className="board__hint t-lead">Sketch your problem</p>}
          <div className="board__controls" onClick={returnToCanvas}>
            <BoardFloating engine={engine} className="board__zoom">
              <BoardZoomChip zoom={board.zoom} onPress={engine.fit} />
            </BoardFloating>
            {failedOn === events && (
              <BoardFloating engine={engine}>
                <p role="alert" className="board-panel board-note t-ui">
                  <span className="board-note__text">Your drawing could not be turned into a picture. Press Done again.</span>
                  <button type="button" className="board-note__action" onClick={dismissNotice}><span className="link link--ui link--strong">Dismiss</span></button>
                </p>
              </BoardFloating>
            )}
            <BoardFloating engine={engine}>
              <BoardPencilChip pencilMode={board.pencilMode} onUseFinger={() => engine.setPencilMode(false)} />
            </BoardFloating>
            {speech && <BoardFloating engine={engine} className="board__speech">{speech}</BoardFloating>}
            <div ref={clearRef} className="board__clear" />
            <BoardFloating engine={engine}>
              <BoardToolStrip {...board} narrow={narrow} />
            </BoardFloating>
          </div>
        </div>
      </div>
    </BoardDialog>
  );
}
