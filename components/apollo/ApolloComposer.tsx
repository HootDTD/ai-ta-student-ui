"use client";
import { AnimatePresence } from "framer-motion";
import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Composer, type ComposerHandle, type ComposerProps } from "@/components/chat/Composer";
import { SketchButton } from "@/components/hoot/SketchButton";
import { SketchNotices } from "@/components/hoot/SketchNotices";
import { type SketchHandle, useSketch } from "@/components/hoot/useSketch";
import { type SpeechHandle, useSpeech } from "@/components/hoot/useSpeech";
import { Notice } from "@/components/ui/Notice";
import { BoardSpeech } from "@/components/voice/BoardSpeech";
import { VoiceButton } from "@/components/voice/VoiceButton";
import { VoiceConsent } from "@/components/voice/VoiceConsent";
import { VoiceHeader } from "@/components/voice/VoiceHeader";
import { VoiceNotice } from "@/components/voice/VoiceNotice";
import { createWorkDraft } from "@/lib/inputs/draft/workDraft";
import { useSpeechAvailable } from "@/lib/voice/useSpeechAvailable";
import { ApolloSketchTile } from "./ApolloSketchTile";
import { useSketchReading } from "./useSketchReading";

export type ApolloComposerProps = Omit<ComposerProps, "draftStore" | "sendable" | "trayLead"> & {
  /** The session's course: who may have a sketch read and speech turned into text. Null hides both. */
  courseId: number | null;
  /** The parent's mirror of the draft, which outlives this composer. */
  draftStore: { current: string };
};

/** Apollo's composer: the shared one plus the whiteboard and dictation. Both end as text in the box, so what a
 *  level receives, checks and stores is the typed message it always was. */
export const ApolloComposer = forwardRef<ComposerHandle, ApolloComposerProps>(function ApolloComposer(
  { courseId, draftStore, onSend, header, extraActions, busy, ...composer }, ref) {
  const composerRef = useRef<ComposerHandle | null>(null);
  const sketchRef = useRef<SketchHandle>(null);
  const speechRef = useRef<SpeechHandle>(null);
  const [work] = useState(() => {
    const draft = createWorkDraft();
    draft.text.current = draftStore.current;
    return draft;
  });
  // The composer writes its text here: to the draft that dictation edits, and to the parent's mirror.
  const [text] = useState(() => ({
    get current() {
      return work.text.current;
    },
    set current(next: string) {
      work.text.current = next;
      draftStore.current = next;
    },
  }));
  useImperativeHandle(ref, () => ({
    clear: () => composerRef.current?.clear(),
    restore: (restored) => composerRef.current?.restore(restored),
    focus: () => composerRef.current?.focus(),
    caret: () => composerRef.current?.caret() ?? null,
    replace: (next, moveCaret) => composerRef.current?.replace(next, moveCaret),
  }), []);

  const speechAvailable = useSpeechAvailable(courseId !== null);
  const sketch = useSketch(sketchRef, work, composerRef);
  const speech = useSpeech(speechRef, work, composerRef, courseId, speechAvailable);
  const sketchRead = useSketchReading(work, composerRef, courseId, () => sketchRef.current?.focusComposer());
  const { board, boardEvents, attached, shown } = sketch;
  const { offered, voice, controls, spoken } = speech;

  const send = async (typed: string) => {
    sketchRead.dismiss();
    if (voice.state.name === "idle") return onSend(typed);
    // The last spoken words are still on their way into the box.
    if (busy || !(await speech.finish())) return;
    onSend(work.text.current);
  };
  const openBoard = (opener: HTMLElement) => {
    sketchRead.forget();
    void sketch.open(opener);
  };
  const readShown = () => {
    const drawn = work.read().sketch ?? sketch.picture.sketch;
    if (drawn === null) return;
    if (!attached) work.setBoard({ sketch: drawn });
    void sketchRead.read(drawn);
  };
  const keepWhatWasHeard = () => {
    void voice.stop();
    composerRef.current?.focus();
  };

  return (
    <>
      <SketchNotices sketch={sketch} onSendAgain={readShown} />
      <AnimatePresence initial={false}>
        {sketchRead.notice && (
          <Notice key={sketchRead.notice.text} tone={sketchRead.notice.tone} role={sketchRead.notice.tone === "danger" ? "alert" : "status"}>
            <p>
              {sketchRead.notice.text}
              {sketchRead.notice.retry && <> <button type="button" className="link link--ui link--strong" onClick={readShown}>Try again</button></>}
            </p>
          </Notice>
        )}
      </AnimatePresence>
      <VoiceNotice voice={voice} controls={controls} onSend={() => void send(work.text.current)} onEdit={keepWhatWasHeard} />
      <div className="contents" {...speech.fieldEvents}>
        <Composer
          {...composer}
          ref={composerRef}
          draftStore={text}
          onSend={(typed) => void send(typed)}
          busy={busy || sketchRead.reading}
          sendable={speech.expectsWords}
          header={
            <>
              {offered && <div className="composer-inputs"><VoiceHeader voice={voice} controls={controls} spoken={spoken} /></div>}
              {header}
            </>
          }
          trayLead={courseId !== null && shown && (
            <ApolloSketchTile
              sketch={shown}
              reading={sketchRead.reading}
              tileRef={sketch.tileRef}
              onOpen={openBoard}
              onRead={readShown}
              onRemove={() => {
                sketchRead.forget();
                sketch.remove();
              }}
            />
          )}
          extraActions={
            <>
              {courseId !== null && <SketchButton buttonRef={sketch.buttonRef} loading={sketch.loading} open={async (opener) => openBoard(opener)} />}
              {controls.available && <VoiceButton voice={voice} controls={controls} place="composer" />}
              {extraActions}
            </>
          }
        />
      </div>
      <AnimatePresence>
        {board && (
          <board.Board
            key={board.opening}
            clock={board.clock}
            initial={boardEvents}
            attached={false}
            speech={offered && <BoardSpeech voice={voice} controls={controls} spoken={spoken} />}
            onEvents={sketch.keepEvents}
            onDone={(drawn) => {
              sketch.finish(drawn);
              void sketchRead.read(drawn);
            }}
            onCancel={sketch.cancel}
          />
        )}
      </AnimatePresence>
      <VoiceConsent controls={controls} />
    </>
  );
});
