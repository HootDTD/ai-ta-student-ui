"use client";
import { AnimatePresence } from "framer-motion";
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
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
import { isMicrophoneWanted } from "@/components/voice/useVoiceControls";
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

export type ApolloComposerHandle = ComposerHandle & {
  /** A sketch or speech that is not text in the box yet: being read, waiting to be read, or still being heard. */
  unfinished: () => boolean;
};

/** Apollo's composer: the shared one plus the whiteboard and dictation. Both end as text in the box, so what a
 *  level receives, checks and stores is the typed message it always was. */
export const ApolloComposer = forwardRef<ApolloComposerHandle, ApolloComposerProps>(function ApolloComposer(
  { courseId, draftStore, onSend, header, extraActions, busy, inputDisabled, ...composer }, ref) {
  // While a message is being sent the box is the parent's to clear or restore: nothing new goes into it.
  const locked = !!inputDisabled;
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
    unfinished: () => latest.current.unfinished,
  }), []);

  const speechAvailable = useSpeechAvailable(courseId !== null);
  const sketch = useSketch(sketchRef, work, composerRef);
  const speech = useSpeech(speechRef, work, composerRef, courseId, speechAvailable);
  const sketchRead = useSketchReading(work, composerRef, courseId, locked, () => sketchRef.current?.focusComposer());
  const { board, boardEvents, attached, shown } = sketch;
  const { offered, voice, controls, spoken } = speech;
  const { reading, forget } = sketchRead;
  // Not `limit_reached` or `failed`: nothing more is coming from those, and they last until Talk is pressed again.
  const heard = isMicrophoneWanted(voice.state) || voice.state.name === "finalising";

  const latest = useRef({ onSend, busy: !!busy, reading, unfinished: false });
  useLayoutEffect(() => {
    latest.current = { onSend, busy: !!busy, reading, unfinished: reading || shown !== null || heard || speech.expectsWords };
  });
  const finishing = useRef(false);

  const send = async (typed: string) => {
    // Cmd+Enter reaches here while SEND is disabled: a message never leaves without the sketch that is being read,
    // and a second press never sends the same words twice.
    if (reading || finishing.current) return;
    sketchRead.dismiss();
    if (voice.state.name === "idle") return onSend(typed);
    if (busy) return;
    // The last spoken words are still on their way into the box.
    finishing.current = true;
    const complete = await speech.finish().finally(() => {
      finishing.current = false;
    });
    if (!complete || latest.current.busy || latest.current.reading) return;
    latest.current.onSend(work.text.current);
  };
  const openBoard = (opener: HTMLElement) => {
    if (!locked) void sketch.open(opener);
  };
  // However the board came to be open, a read of the earlier drawing no longer lands.
  const boardOpen = board !== null;
  useEffect(() => {
    if (boardOpen) forget();
  }, [boardOpen, forget]);
  // A microphone that is switched on during a send would dictate into a box that is about to be cleared.
  const micWanted = isMicrophoneWanted(voice.state);
  const stopMic = voice.stop;
  useEffect(() => {
    if (locked && micWanted) void stopMic();
  }, [locked, micWanted, stopMic]);
  const readShown = () => {
    const drawn = work.read().sketch ?? sketch.picture.sketch;
    if (drawn === null || locked) return;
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
          busy={busy || reading}
          inputDisabled={inputDisabled}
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
              reading={reading}
              disabled={locked}
              tileRef={sketch.tileRef}
              onOpen={openBoard}
              onRead={readShown}
              onRemove={() => {
                forget();
                sketch.remove();
              }}
            />
          )}
          extraActions={
            <>
              {courseId !== null && <SketchButton buttonRef={sketch.buttonRef} loading={sketch.loading} disabled={locked} open={async (opener) => openBoard(opener)} />}
              {controls.available && <VoiceButton voice={voice} controls={controls} place="composer" disabled={locked} />}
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
