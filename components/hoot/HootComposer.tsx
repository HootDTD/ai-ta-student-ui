"use client";
import { AnimatePresence } from "framer-motion";
import type { Ref, RefObject } from "react";
import { Composer, type ComposerHandle, type ComposerProps } from "@/components/chat/Composer";
import { BoardSpeech } from "@/components/voice/BoardSpeech";
import { VoiceButton } from "@/components/voice/VoiceButton";
import { VoiceConsent } from "@/components/voice/VoiceConsent";
import { VoiceHeader } from "@/components/voice/VoiceHeader";
import { VoiceNotice } from "@/components/voice/VoiceNotice";
import { useLatest } from "@/lib/inputs/dom/useLatest";
import type { WorkDraft } from "@/lib/inputs/draft/workDraft";
import { SketchButton } from "./SketchButton";
import { SketchNotices } from "./SketchNotices";
import { SketchTile } from "./SketchTile";
import { type SketchHandle, useSketch } from "./useSketch";
import { type SpeechHandle, useSpeech } from "./useSpeech";

type HootComposerProps = Omit<ComposerProps, "draftStore" | "extraActions" | "header" | "onSend" | "sendable" | "trayLead"> & {
  composerRef: RefObject<ComposerHandle | null>;
  sketchRef: Ref<SketchHandle>;
  speechRef: Ref<SpeechHandle>;
  work: WorkDraft;
  courseId: number | null;
  /** The server can turn speech into text. */
  speechAvailable: boolean;
  /** Sends the draft as it is in `work`, once the last spoken words are in it. */
  onSend: () => void;
};

/** The chat home's composer: the shared one plus the whiteboard and dictation. */
export function HootComposer({ composerRef, sketchRef, speechRef, work, courseId, speechAvailable, onSend, ...composer }: HootComposerProps) {
  const sketch = useSketch(sketchRef, work, composerRef);
  const speech = useSpeech(speechRef, work, composerRef, courseId, speechAvailable);
  const latestSend = useLatest(onSend);
  const { board, boardEvents, attached, shown } = sketch;
  const { offered, voice, controls, spoken } = speech;

  const send = async () => {
    const isIdle = voice.state.name === "idle";
    if (!isIdle && (composer.busy || !(await speech.finish()))) return;
    latestSend.current();
  };
  const keepWhatWasHeard = () => {
    void voice.stop();
    composerRef.current?.focus();
  };

  return (
    <>
      <SketchNotices sketch={sketch} onSendAgain={() => void send()} />
      <VoiceNotice voice={voice} controls={controls} onSend={() => void send()} onEdit={keepWhatWasHeard} />
      <div {...speech.fieldEvents}>
        <Composer
          {...composer}
          ref={composerRef}
          draftStore={work.text}
          onSend={() => void send()}
          sendable={attached || speech.expectsWords}
          header={offered && <VoiceHeader voice={voice} controls={controls} spoken={spoken} />}
          trayLead={shown && <SketchTile {...sketch} sketch={shown} />}
          extraActions={
            <>
              <SketchButton {...sketch} />
              {controls.available && <VoiceButton voice={voice} controls={controls} place="composer" />}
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
            attached={attached}
            speech={offered && <BoardSpeech voice={voice} controls={controls} spoken={spoken} />}
            onEvents={sketch.keepEvents}
            onDone={sketch.finish}
            onCancel={sketch.cancel}
          />
        )}
      </AnimatePresence>
      <VoiceConsent controls={controls} />
    </>
  );
}
