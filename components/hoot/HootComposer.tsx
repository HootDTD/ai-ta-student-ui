"use client";
import { AnimatePresence } from "framer-motion";
import type { Ref, RefObject } from "react";
import { Composer, type ComposerHandle, type ComposerProps } from "@/components/chat/Composer";
import type { WorkDraft } from "@/lib/inputs/draft/workDraft";
import { SketchButton } from "./SketchButton";
import { SketchNotices } from "./SketchNotices";
import { SketchTile } from "./SketchTile";
import { type SketchHandle, useSketch } from "./useSketch";

type HootComposerProps = Omit<ComposerProps, "draftStore" | "extraActions" | "sendable" | "trayLead"> & {
  composerRef: RefObject<ComposerHandle | null>;
  sketchRef: Ref<SketchHandle>;
  work: WorkDraft;
};

/** The chat home's composer: the shared one plus the whiteboard. */
export function HootComposer({ composerRef, sketchRef, work, ...composer }: HootComposerProps) {
  const sketch = useSketch(sketchRef, work, composerRef);
  const { board, boardEvents, attached, shown } = sketch;
  return (
    <>
      <SketchNotices sketch={sketch} onSendAgain={() => composer.onSend(work.text.current)} />
      <Composer
        {...composer}
        ref={composerRef}
        draftStore={work.text}
        sendable={attached}
        trayLead={shown && <SketchTile {...sketch} sketch={shown} />}
        extraActions={<SketchButton {...sketch} />}
      />
      <AnimatePresence>
        {board && (
          <board.Board
            key={board.opening}
            clock={board.clock}
            initial={boardEvents}
            attached={attached}
            onEvents={sketch.keepEvents}
            onDone={sketch.finish}
            onCancel={sketch.cancel}
          />
        )}
      </AnimatePresence>
    </>
  );
}
