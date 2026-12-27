import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ComposerHandle } from "@/components/chat/Composer";
import type { Sketch } from "@/lib/inputs/contract";
import { turnToWork } from "@/lib/inputs/draft/toRequest";
import { EMPTY_TURN, type WorkDraft } from "@/lib/inputs/draft/workDraft";
import { type ReadResult, requestSketchReading } from "@/lib/inputs/reading/readSketch";
import { type ReadNotice, appendToDraft, failedReadNotice, readNotice, readingToText, unsureLines } from "@/lib/inputs/reading/readingText";

export type SketchReading = ReturnType<typeof useSketchReading>;

/** A level takes typed text, so a sketch is read into the box: the student checks the words and sends them as their own.
 *  `locked` is true while a message is being sent: the box is then the parent's to clear or restore, so a reading
 *  that arrives waits until the send is over. */
export function useSketchReading(
  work: WorkDraft, composerRef: RefObject<ComposerHandle | null>, courseId: number | null, locked: boolean, focusAfterRead: () => void) {
  const [reading, setReading] = useState(false);
  const [notice, setNotice] = useState<ReadNotice | null>(null);
  const request = useRef<AbortController | null>(null);
  const held = useRef<ReadResult | null>(null);

  const abandon = useCallback(() => {
    request.current?.abort();
    request.current = null;
    held.current = null;
  }, []);
  useEffect(() => abandon, [abandon]);

  const finish = (result: ReadResult | null) => {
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
  const latest = useRef({ locked, finish });
  useLayoutEffect(() => {
    latest.current = { locked, finish };
  });
  useEffect(() => {
    if (locked || held.current === null) return;
    const result = held.current;
    held.current = null;
    // Not from inside the effect: the composer puts text in with flushSync, which React refuses there.
    queueMicrotask(() => latest.current.finish(result));
  }, [locked]);

  const read = async (drawn: Sketch) => {
    if (courseId === null) return;
    abandon();
    const controller = new AbortController();
    request.current = controller;
    setNotice(null);
    setReading(true);
    let result: ReadResult | null;
    try {
      const sent = await turnToWork({ ...EMPTY_TURN, boardEvents: drawn.events, sketch: drawn }, null);
      result = sent === null ? null : await requestSketchReading(courseId, sent, controller.signal);
    } catch {
      result = { ok: false, reason: "failed" };
    }
    // Abandoned: the student reopened the board, removed the sketch, or the composer is gone.
    if (controller.signal.aborted) return;
    request.current = null;
    if (result?.ok && latest.current.locked) held.current = result;
    else finish(result);
  };

  return {
    reading,
    notice,
    read,
    /** Stops a read in flight and takes its notice away. */
    forget: useCallback(() => {
      abandon();
      setReading(false);
      setNotice(null);
    }, [abandon]),
    dismiss: () => setNotice(null),
  };
}
