import { useCallback, useEffect, useState } from "react";
import type { BoardEvent, Sketch } from "@/lib/inputs/contract";
import { useLatest } from "@/lib/inputs/dom/useLatest";
import type { BoardSide } from "@/lib/whiteboard/palette";
import { loadBoard } from "./loadBoard";

const draw = async (events: BoardEvent[], side: BoardSide): Promise<Sketch | "failed" | null> => {
  if (events.length === 0) return null;
  const board = await loadBoard();
  if (board === null) return "failed";
  try {
    return board.renderSketch(events, side);
  } catch (error) {
    if (error instanceof Error) return "failed";
    throw error;
  }
};

/** The picture of a board log that has none: a draft that was cancelled or came back with a reload. */
export function useSketchPicture(events: BoardEvent[], side: BoardSide, isBoardOpen: boolean) {
  const [picture, setPicture] = useState<Sketch | "failed" | null>(null);
  const latest = useLatest(events);
  const redraw = useCallback(async () => {
    const drawn = await draw(events, side);
    if (latest.current === events) setPicture(drawn);
  }, [events, side, latest]);

  useEffect(() => {
    if (!isBoardOpen) void redraw();
  }, [redraw, isBoardOpen]);

  const current = events.length === 0 ? null : picture;
  return { sketch: current === "failed" ? null : current, failed: current === "failed", redraw };
}

/** Draws an attached sketch again when the theme changes, since its pictures are painted on the board's paper. */
export function useThemedSketch(sketch: Sketch | null, side: BoardSide, replace: (redrawn: Sketch) => void): void {
  const latest = useLatest({ sketch, replace });
  useEffect(() => {
    const attached = latest.current.sketch;
    if (attached === null || attached.side === side) return;
    void draw(attached.events, side).then((redrawn) => {
      if (redrawn !== null && redrawn !== "failed" && latest.current.sketch === attached) latest.current.replace(redrawn);
    });
  }, [side, latest]);
}
