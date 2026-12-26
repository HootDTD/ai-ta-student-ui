import { useState } from "react";
import type { BoardEvent, Sketch } from "@/lib/inputs/contract";
import type { BoardEngine } from "@/lib/whiteboard/board";
import { renderSketch } from "@/lib/whiteboard/export";
import type { BoardSide } from "@/lib/whiteboard/palette";

export function useFinish(engine: BoardEngine, side: BoardSide, onDone: (sketch: Sketch) => void) {
  const [failedOn, setFailedOn] = useState<BoardEvent[] | null>(null);

  const draw = (events: BoardEvent[]): Sketch | null => {
    try {
      return renderSketch(events, side);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      setFailedOn(events);
      return null;
    }
  };

  return {
    finish: () => {
      engine.settle();
      const sketch = draw(engine.read().events);
      if (sketch !== null) onDone(sketch);
    },
    failedOn,
    dismissFailure: () => setFailedOn(null),
  };
}
