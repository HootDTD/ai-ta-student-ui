"use client";
import { AnimatePresence } from "framer-motion";
import { type Ref, type RefObject, useEffect, useRef, useSyncExternalStore } from "react";
import { Composer, type ComposerHandle, type ComposerProps } from "@/components/chat/Composer";
import { LiveCard } from "@/components/live/LiveCard";
import { LiveNotice } from "@/components/live/LiveNotice";
import { LivePresenceChip } from "@/components/live/LivePresenceChip";
import { useLive } from "@/components/live/useLive";
import { Fold } from "@/components/ui/Fold";
import { BoardSpeech } from "@/components/voice/BoardSpeech";
import { VoiceButton } from "@/components/voice/VoiceButton";
import { VoiceConsent } from "@/components/voice/VoiceConsent";
import { VoiceHeader } from "@/components/voice/VoiceHeader";
import { VoiceNotice } from "@/components/voice/VoiceNotice";
import { useLatest } from "@/lib/inputs/dom/useLatest";
import type { WorkDraft } from "@/lib/inputs/draft/workDraft";
import { isSessionOpen } from "@/lib/voice/voiceState";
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

/** The chat home's composer: the shared one plus the whiteboard, dictation and Hoot following along. */
export function HootComposer({ composerRef, sketchRef, speechRef, work, courseId, speechAvailable, onSend, ...composer }: HootComposerProps) {
  const sketch = useSketch(sketchRef, work, composerRef);
  const speech = useSpeech(speechRef, work, composerRef, courseId, speechAvailable);
  const latestSend = useLatest(onSend);
  const { board, boardEvents, attached, shown } = sketch;
  const { offered, voice, controls, spoken } = speech;
  const isSpeaking = () => voice.progress.read().speaking;
  const live = useLive(work, courseId, useSyncExternalStore(voice.progress.subscribe, isSpeaking, isSpeaking));
  const isLiveOpen = live.presence !== "off" || live.failed;
  const card = { live, listening: voice.state.name === "listening" || voice.state.name === "reconnecting" };
  const chip = <LivePresenceChip live={live} />;

  const isLiveRowOpen = live.offered && board === null && (isLiveOpen || isSessionOpen(voice.shown));
  const liveRowRef = useRef<HTMLDivElement>(null);
  const moveFocusOn = useLatest(sketch.focusComposer);
  useEffect(() => {
    if (!isLiveRowOpen && liveRowRef.current?.contains(document.activeElement)) moveFocusOn.current();
  }, [isLiveRowOpen, moveFocusOn]);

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
          header={
            <div className="composer-inputs">
              <div ref={liveRowRef}>
                <Fold open={isLiveRowOpen}><LiveCard {...card} layout="row" chip={chip} /></Fold>
              </div>
              {offered && <VoiceHeader voice={voice} controls={controls} spoken={spoken} />}
            </div>
          }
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
            live={live.offered ? {
              chip,
              panel: isLiveOpen && <LiveCard {...card} layout="panel" />,
              stack: <LiveCard {...card} layout="stack" chip={chip} />,
              outlined: live.outlined,
              onWorking: live.setDrawing,
            } : undefined}
            onEvents={sketch.keepEvents}
            onDone={sketch.finish}
            onCancel={sketch.cancel}
          />
        )}
      </AnimatePresence>
      <VoiceConsent controls={controls} />
      <LiveNotice live={live} />
    </>
  );
}
