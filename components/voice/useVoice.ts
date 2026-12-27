import { useEffect, useState, useSyncExternalStore } from "react";
import type { SpeechItem } from "@/lib/inputs/contract";
import { useLatest } from "@/lib/inputs/dom/useLatest";
import type { TurnClock } from "@/lib/inputs/timeline";
import type { Store } from "@/lib/voice/store";
import type { Completion } from "@/lib/voice/transcriber";
import { createVoiceSession } from "@/lib/voice/voiceSession";
import type { VoiceProgress, VoiceState } from "@/lib/voice/voiceState";
import { useShownState } from "./useShownState";

type VoiceOptions = {
  courseId: () => number;
  openClock: () => TurnClock;
  onPhrase: (phrase: SpeechItem) => void;
};

export type VoiceController = {
  state: VoiceState;
  /** The state as the student sees it: a short wait is not shown. */
  shown: VoiceState;
  /** Changes too often for React state: subscribe to it. */
  progress: Store<VoiceProgress>;
  level: { readonly current: number };
  /** Starts, or resumes when paused. Call it directly in the tap handler. */
  start: () => Promise<void>;
  pause: () => void;
  /** Releases the microphone at once and waits up to 4 s for the last words. */
  stop: () => Promise<Completion>;
  /** Ends the turn: outstanding words are dropped and its ten minutes start again. */
  reset: () => void;
};

/** One microphone session, for the composer and the board alike. */
export function useVoice(options: VoiceOptions): VoiceController {
  const latest = useLatest(options);
  const [session] = useState(() =>
    createVoiceSession({
      courseId: () => latest.current.courseId(),
      openClock: () => latest.current.openClock(),
      onPhrase: (phrase) => latest.current.onPhrase(phrase),
    }),
  );
  const state = useSyncExternalStore(session.state.subscribe, session.state.read, session.state.read);
  const shown = useShownState(state);

  useEffect(() => {
    const pauseWhenHidden = () => {
      if (document.visibilityState === "hidden") session.hide();
    };
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => document.removeEventListener("visibilitychange", pauseWhenHidden);
  }, [session]);

  const { progress, level, start, pause, stop, reset } = session;
  return { state, shown, progress, level, start, pause, stop, reset };
}
