import { type CompositionEvent, type KeyboardEvent, type Ref, type RefObject, useEffect, useImperativeHandle, useSyncExternalStore } from "react";
import type { ComposerHandle } from "@/components/chat/Composer";
import { useVoice, type VoiceController } from "@/components/voice/useVoice";
import { useVoiceControls } from "@/components/voice/useVoiceControls";
import { spokenWords } from "@/lib/inputs/draft/speech";
import type { WorkDraft } from "@/lib/inputs/draft/workDraft";

/** What the page may ask of the composer's microphone. */
export type SpeechHandle = {
  talk: () => void;
  /** Stops recording and waits for the last words. False when some are missing; the student has then been told. */
  finish: () => Promise<boolean>;
};

const RECORDING: VoiceController["state"]["name"][] = ["listening", "reconnecting", "finalising"];

/** Dictation into the draft: phrases go where the microphone was started, and an input method is never interrupted. */
export function useSpeech(ref: Ref<SpeechHandle>, work: WorkDraft, composerRef: RefObject<ComposerHandle | null>, courseId: number | null, available: boolean) {
  const showText = (moveCaret: (caret: number) => number) => composerRef.current?.replace(work.text.current, moveCaret);
  const offered = available && courseId !== null;
  const session = useVoice({
    courseId: () => {
      if (courseId === null) throw new Error("Speech was started without a course");
      return courseId;
    },
    openClock: work.openClock,
    onPhrase: (phrase) => showText(work.addPhrase(phrase)),
  });
  const { state, progress, stop, reset } = session;
  const voice: VoiceController = {
    ...session,
    start: () => {
      if (state.name === "idle" || state.name === "failed") work.startSpeech(composerRef.current?.caret() ?? null);
      return session.start();
    },
  };
  const controls = useVoiceControls(voice, offered);
  const areWordsOutstanding = () => progress.read().outstanding;
  const outstanding = useSyncExternalStore(progress.subscribe, areWordsOutstanding, areWordsOutstanding);
  const readSpoken = () => spokenWords(work.turn());
  const spoken = useSyncExternalStore(work.subscribe, readSpoken, readSpoken);
  const finish = async () => state.name === "idle" || (await stop()) === "complete";

  useImperativeHandle(ref, () => ({ talk: controls.pressAndFocusMic, finish }));

  // Leaving the chat view stops the microphone. Words still on their way reach the draft, unless it is replaced first.
  useEffect(() => {
    const unsubscribe = work.onReplaced(() => reset());
    return () => {
      void stop().then(unsubscribe);
      work.flush();
    };
  }, [work, stop, reset]);

  return {
    offered,
    voice,
    controls,
    spoken,
    finish,
    expectsWords: RECORDING.includes(state.name) || (outstanding && state.name !== "failed"),
    fieldEvents: {
      onCompositionStart: work.startComposition,
      onCompositionEnd: ({ target }: CompositionEvent) => {
        if (target instanceof HTMLTextAreaElement) showText(work.endComposition(target.value));
      },
      onKeyDown: (event: KeyboardEvent) => {
        const isUndo = (event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "z";
        const moveCaret = isUndo && event.target instanceof HTMLTextAreaElement ? work.undoLastPhrase() : null;
        if (moveCaret === null) return;
        event.preventDefault();
        showText(moveCaret);
      },
    },
  };
}
