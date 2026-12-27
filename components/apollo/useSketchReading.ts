import { type RefObject, useEffect, useRef, useState } from "react";
import type { ComposerHandle } from "@/components/chat/Composer";
import type { Sketch } from "@/lib/inputs/contract";
import { turnToWork } from "@/lib/inputs/draft/toRequest";
import { EMPTY_TURN, type WorkDraft } from "@/lib/inputs/draft/workDraft";
import { requestSketchReading } from "@/lib/inputs/reading/readSketch";
import { type ReadNotice, appendToDraft, failedReadNotice, readNotice, readingToText, unsureLines } from "@/lib/inputs/reading/readingText";

export type SketchReading = ReturnType<typeof useSketchReading>;

/** A level takes typed text, so a sketch is read into the box: the student checks the words and sends them as their own. */
export function useSketchReading(work: WorkDraft, composerRef: RefObject<ComposerHandle | null>, courseId: number | null, focusAfterRead: () => void) {
  const [reading, setReading] = useState(false);
  const [notice, setNotice] = useState<ReadNotice | null>(null);
  const request = useRef<AbortController | null>(null);

  const abandon = () => {
    request.current?.abort();
    request.current = null;
  };
  useEffect(() => abandon, []);

  const read = async (drawn: Sketch) => {
    if (courseId === null) return;
    abandon();
    const controller = new AbortController();
    request.current = controller;
    setNotice(null);
    setReading(true);
    const sent = await turnToWork({ ...EMPTY_TURN, boardEvents: drawn.events, sketch: drawn }, null);
    const result = sent === null ? null : await requestSketchReading(courseId, sent, controller.signal);
    // Abandoned: the student reopened the board, removed the sketch, or the composer is gone.
    if (controller.signal.aborted) return;
    request.current = null;
    setReading(false);
    if (result === null) return setNotice(failedReadNotice("too_many_shapes"));
    if (!result.ok) return setNotice(result.reason === "cancelled" ? null : failedReadNotice(result.reason));
    const text = readingToText(result.reading);
    if (text === "") return setNotice(failedReadNotice("empty"));
    const next = appendToDraft(work.text.current, text);
    work.setBoard({ sketch: null, boardEvents: [] });
    setNotice(readNotice(unsureLines(result.reading)));
    // The tile that had focus is going. With the field in focus, typing goes on after what was read.
    focusAfterRead();
    composerRef.current?.replace(next, () => next.length);
  };

  return {
    reading,
    notice,
    read,
    /** Stops a read in flight and takes its notice away. */
    forget: () => {
      abandon();
      setReading(false);
      setNotice(null);
    },
    dismiss: () => setNotice(null),
  };
}
