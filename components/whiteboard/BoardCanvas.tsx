import { AnimatePresence } from "framer-motion";
import { type PointerEvent, type RefObject, useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { isOnPaper } from "@/lib/whiteboard/barPlacement";
import type { BoardEngine } from "@/lib/whiteboard/board";
import { moveShapes } from "@/lib/whiteboard/geometry";
import { frameOnScreen } from "@/lib/whiteboard/selectionFrame";
import { toBoard } from "@/lib/whiteboard/tools/hand";
import { cursorAt, selectedShapes } from "@/lib/whiteboard/tools/select";
import type { ToolId } from "@/lib/whiteboard/tools/tool";
import { BoardOutline } from "./BoardOutline";
import { BoardSelectionBar } from "./BoardSelectionBar";
import { BoardShortcuts } from "./BoardShortcuts";
import { BoardTextEditor } from "./BoardTextEditor";
import { useBoardSide } from "./useBoardSide";
import { useCanvas } from "./useCanvas";
import { canvasPoint, usePointerInput } from "./usePointerInput";
import { useShortcuts } from "./useShortcuts";

const ERASER_RING =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' fill='none'%3E%3Ccircle cx='14' cy='14' r='13' stroke='%23000'/%3E%3Ccircle cx='14' cy='14' r='12' stroke='%23d4d4d4'/%3E%3C/svg%3E\") 14 14, crosshair";

const CURSORS: Record<Exclude<ToolId, "select">, string> = {
  hand: "grab",
  pen: "crosshair",
  eraser: ERASER_RING,
  rect: "crosshair",
  ellipse: "crosshair",
  arrow: "crosshair",
  line: "crosshair",
  text: "crosshair",
};

type BoardCanvasProps = {
  engine: BoardEngine;
  rootRef: RefObject<HTMLElement | null>;
  clearRef: RefObject<HTMLElement | null>;
  /** The id of the shape Hoot is talking about. */
  outlined: string | null;
  onDone: () => void;
};

export function BoardCanvas({ engine, rootRef, clearRef, outlined, onDone }: BoardCanvasProps) {
  const sceneRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const state = useSyncExternalStore(engine.subscribe, engine.read);
  const [selectCursor, setSelectCursor] = useState("default");
  const focusCanvas = useCallback(() => liveRef.current?.focus({ preventScroll: true }), []);
  useCanvas({ rootRef, clearRef, sceneRef, liveRef }, engine, useBoardSide());
  useLayoutEffect(() => {
    if (outlined !== null) engine.reveal(outlined);
  }, [engine, outlined]);
  usePointerInput(liveRef, engine);
  useShortcuts(liveRef, engine, onDone);

  const { tool, view, paper, strokeActive, placing, editing } = state;
  const selected = moveShapes(selectedShapes(state), ...state.nudge);
  const followPointer = ({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>) => {
    if (tool === "select" && !strokeActive) {
      setSelectCursor(cursorAt(state, toBoard(view, canvasPoint(currentTarget, [clientX, clientY]))));
    }
  };
  const cursor = () => {
    if (placing && selected.length > 0) return "crosshair";
    if (tool === "select") return selectCursor;
    return tool === "hand" && strokeActive ? "grabbing" : CURSORS[tool];
  };
  return (
    <>
      <canvas ref={sceneRef} aria-hidden="true" className="board-canvas" />
      <canvas
        ref={liveRef}
        role="application"
        aria-label="Drawing area"
        tabIndex={0}
        onPointerMove={followPointer}
        style={{ cursor: cursor() }}
        className="board-canvas board-canvas--live"
      />
      <BoardOutline shape={state.shapes.find(({ id }) => id === outlined)} view={view} />
      {selected.length > 0 && paper !== null && !strokeActive && isOnPaper(frameOnScreen(selected, view), paper) && (
        <BoardSelectionBar {...{ engine, selected, view, paper, placing, focusCanvas }} />
      )}
      {editing !== null && paper !== null && (
        <BoardTextEditor key={editing.id} engine={engine} shape={editing} view={view} clearBottom={paper.clear.bottom} />
      )}
      <AnimatePresence>
        {state.shortcutsOpen && <BoardShortcuts engine={engine} characterKeys={state.characterKeys} />}
      </AnimatePresence>
    </>
  );
}
