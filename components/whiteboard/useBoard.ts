import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { BoardEvent } from "@/lib/inputs/contract";
import type { TurnClock } from "@/lib/inputs/timeline";
import { createBoard } from "@/lib/whiteboard/board";
import { readHistory } from "@/lib/whiteboard/history";

type BoardOptions = { clock: TurnClock; initial: BoardEvent[]; onEvents: (events: BoardEvent[]) => void };

export function useBoard({ clock, initial, onEvents }: BoardOptions) {
  const [engine] = useState(() => createBoard(clock, initial));
  const state = useSyncExternalStore(engine.subscribe, engine.read);
  const { undoable, redoable } = useMemo(() => readHistory(state.events), [state.events]);

  useEffect(() => {
    let { events } = engine.read();
    return engine.subscribe(() => {
      const latest = engine.read().events;
      if (latest === events) return;
      events = latest;
      onEvents(latest);
    });
  }, [engine, onEvents]);

  return {
    ...state,
    engine,
    zoom: state.view.scale,
    canUndo: undoable.length > 0,
    canRedo: redoable.length > 0,
  };
}
