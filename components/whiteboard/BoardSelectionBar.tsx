import { Copy, Maximize2, Minimize2, Move, Trash2 } from "lucide-react";
import { type MouseEvent, useRef, useState } from "react";
import type { Shape } from "@/lib/inputs/contract";
import type { Box } from "@/lib/inputs/timeline";
import { BAR, placeBar } from "@/lib/whiteboard/barPlacement";
import type { BoardEngine } from "@/lib/whiteboard/board";
import { type Paper, toScreen } from "@/lib/whiteboard/tools/hand";
import { selectedShapes, selectionFrame } from "@/lib/whiteboard/tools/select";
import type { View } from "@/lib/whiteboard/tools/tool";
import { BoardButton } from "./BoardButton";
import { MOD } from "./shortcutKeys";
import { useReturnFocus } from "./useReturnFocus";

const STEP = 1.25;

const frameOnScreen = (selected: Shape[], view: View): Box => {
  const [x0, y0, x1, y1] = selectionFrame(selected, view.scale).box;
  return [...toScreen(view, [x0, y0]), ...toScreen(view, [x1, y1])];
};

type BoardSelectionBarProps = {
  engine: BoardEngine;
  selected: Shape[];
  view: View;
  paper: Paper;
  placing: boolean;
  focusCanvas: () => void;
};

export function BoardSelectionBar({ engine, selected, view, paper, placing, focusCanvas }: BoardSelectionBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  useReturnFocus(barRef, focusCanvas);
  const frame = frameOnScreen(selected, view);
  const [scaled, setScaled] = useState({ frame, anchor: frame });
  const anchor = String(frame) === String(scaled.frame) ? scaled.anchor : frame;
  const [left, top] = placeBar(anchor, paper.width, paper.clear);
  const enlarge = (factor: number) => {
    engine.enlarge(factor);
    setScaled({ frame: frameOnScreen(selectedShapes(engine.read()), view), anchor });
  };
  const press = (command: () => void) => ({ detail }: MouseEvent) => {
    command();
    if (detail > 0) focusCanvas();
  };
  return (
    <div
      ref={barRef}
      role="group"
      aria-label="Selection"
      style={{ left, top, ...BAR }}
      className="board-selection board-panel"
    >
      <BoardButton label="Move" aria-pressed={placing} onClick={press(() => engine.setPlacing(!placing))}>
        <Move />
      </BoardButton>
      {placing ? (
        <p role="status" className="board-selection__hint t-ui">Tap where it should go</p>
      ) : (
        <>
          <BoardButton label="Larger" onClick={press(() => enlarge(STEP))}><Maximize2 /></BoardButton>
          <BoardButton label="Smaller" onClick={press(() => enlarge(1 / STEP))}><Minimize2 /></BoardButton>
          <BoardButton label="Duplicate" title={`Duplicate (${MOD} D)`} onClick={press(engine.duplicate)}>
            <Copy />
          </BoardButton>
          <BoardButton label="Delete" title="Delete (Backspace)" onClick={press(engine.remove)}><Trash2 /></BoardButton>
        </>
      )}
    </div>
  );
}
