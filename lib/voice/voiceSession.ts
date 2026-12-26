import type { SpeechItem } from "@/lib/inputs/contract";
import type { TurnClock } from "@/lib/inputs/timeline";
import { createMicrophone } from "./microphone";
import type { RecordedChunk } from "./recording";
import { createStore } from "./store";
import { createTranscriber, type Completion } from "./transcriber";
import type { VoiceProgress, VoiceState } from "./voiceState";
import { createWakeLock } from "./wakeLock";

type SessionOptions = {
  /** The course whose membership the speech token is checked against. */
  courseId: () => number;
  openClock: () => TurnClock;
  onPhrase: (phrase: SpeechItem) => void;
};

const CHUNKS_PER_SECOND = 10;
const LAST_MINUTE_SECONDS = 540;
const LIMIT_SECONDS = 600;

const toSeconds = (chunks: number) => Math.floor(chunks / CHUNKS_PER_SECOND);

const NO_PROGRESS: VoiceProgress = { seconds: 0, caption: "", outstanding: false, speaking: false };

const createDisplay = () => {
  const state = createStore<VoiceState>({ name: "idle" });
  const progress = createStore(NO_PROGRESS);
  const level = { current: 0 };
  const wakeLock = createWakeLock();
  return {
    state,
    progress,
    level,
    show: (next: VoiceState) => {
      const recording = next.name === "listening" || next.name === "reconnecting";
      wakeLock.setHeld(recording);
      if (!recording) {
        level.current = 0;
        progress.write({ ...progress.read(), speaking: false });
      }
      state.write(next);
    },
  };
};

export const createVoiceSession = ({ courseId, openClock, onPhrase }: SessionOptions) => {
  const { state, progress, level, show } = createDisplay();
  let finishing: Promise<Completion> | null = null;
  let chunks = 0;
  let captured: "nothing" | "audio" | "words" = "nothing";

  const transcriber = createTranscriber({
    courseId,
    onPhrase: (phrase) => {
      captured = "words";
      onPhrase(phrase);
    },
    onProgress: (words) => progress.write({ ...progress.read(), ...words }),
    onFailed: (failure) => {
      const atSecond = toSeconds(chunks - transcriber.waitingChunks());
      microphone.release();
      transcriber.disconnect();
      show(failure === "connection_lost" ? { name: "failed", failure, atSecond } : { name: "failed", failure });
    },
  });

  const receive = ({ audio, level: loudness, signal, speaking, phrase }: RecordedChunk) => {
    chunks += 1;
    if (captured === "nothing") captured = "audio";
    const seconds = toSeconds(chunks);
    const lastMinute = seconds >= LAST_MINUTE_SECONDS;
    show(transcriber.isReconnecting() ? { name: "reconnecting" } : { name: "listening", signal, lastMinute });
    level.current = loudness;
    progress.write({ ...progress.read(), seconds, speaking });
    transcriber.push(audio, phrase);
    if (seconds >= LIMIT_SECONDS) void stop({ name: "limit_reached" });
    else if (signal === "inactive") microphone.pause("inactive");
  };

  const microphone = createMicrophone(openClock, {
    onChunk: receive,
    onPhrase: transcriber.endPhrase,
    onPaused: (reason) => show({ name: "paused", reason }),
    onHoldEnded: transcriber.disconnect,
  });

  const finish = async (ended: VoiceState): Promise<Completion> => {
    microphone.release();
    show({ name: "finalising" });
    const completion = await transcriber.finish();
    finishing = null;
    if (state.read().name !== "finalising") return completion;
    if (completion === "incomplete") show({ name: "failed", failure: "incomplete" });
    else show(captured === "audio" ? { name: "failed", failure: "no_speech" } : ended);
    return completion;
  };

  const stop = (ended: VoiceState): Promise<Completion> => (finishing ??= finish(ended));

  return {
    state,
    progress,
    level,
    start: async () => {
      const { name } = state.read();
      if (finishing !== null) return;
      if (microphone.isOpen()) return microphone.resume();
      if (toSeconds(chunks) >= LIMIT_SECONDS) return show({ name: "limit_reached" });
      if (name !== "paused") captured = "nothing";
      show({ name: "requesting" });
      const outcome = await microphone.open();
      if (outcome === "opened") show({ name: "connecting" });
      else if (outcome !== "stopped") show({ name: "failed", failure: outcome });
    },
    pause: () => {
      if (state.read().name !== "requesting") microphone.pause("student");
    },
    hide: () => microphone.pause("hidden"),
    stop: (): Promise<Completion> => stop({ name: "idle" }),
    reset: () => {
      microphone.release();
      transcriber.discard();
      chunks = 0;
      captured = "nothing";
      progress.write(NO_PROGRESS);
      show({ name: "idle" });
    },
  };
};
