import { beforeEach, vi } from "vitest";
import type { SpeechItem } from "@/lib/inputs/contract";
import { startClock } from "@/lib/inputs/timeline";
import { openCapture, type Capture } from "../capture";
import { createVoiceSession } from "../voiceSession";
import { chunksAt, hold } from "./chunks";
import { SocketDouble } from "./socketDouble";
import { settle, withSpeechServer } from "./speechServer";

vi.mock("../capture", () => ({ openCapture: vi.fn() }));

type OpenCapture = typeof openCapture;
type Microphone = { listeners: Parameters<OpenCapture>[0]; signal: AbortSignal; setPaused: ReturnType<typeof vi.fn<Capture["setPaused"]>> };

export const SPEECH = -25;
export const ROOM = -65;

const microphones: Microphone[] = [];

export const latestMicrophone = (): Microphone => {
  const microphone = microphones.at(-1);
  if (microphone === undefined) throw new Error("No microphone was opened");
  return microphone;
};

export const record = (levels: number[]) => {
  const { listeners, signal } = latestMicrophone();
  for (const chunk of chunksAt(levels)) {
    if (!signal.aborted) listeners.onChunk({ ...chunk, samples: new Float32Array(0) });
  }
};

const grant: OpenCapture = async (listeners, signal) => {
  const setPaused = vi.fn<Capture["setPaused"]>();
  const openedAt = performance.now();
  microphones.push({ listeners, signal, setPaused });
  await Promise.resolve();
  listeners.onGranted();
  return { ok: true, capture: { pageTime: (frame) => openedAt + frame / 48, setPaused } };
};

export const setup = () => {
  const phrases: string[] = [];
  const spoken: SpeechItem[] = [];
  const session = createVoiceSession({
    courseId: () => 101,
    openClock: () => startClock(0),
    onPhrase: (phrase) => {
      phrases.push(phrase.text);
      spoken.push(phrase);
    },
  });
  return { session, phrases, spoken, state: session.state.read };
};

export const setupListening = async () => {
  const context = setup();
  await context.session.start();
  record(hold(SPEECH, 1));
  await settle();
  SocketDouble.latest().ready();
  return context;
};

export const setupWithFinalPhrase = async () => {
  const context = await setupListening();
  record(hold(ROOM, 1));
  SocketDouble.latest().transcribe("i1", "So this block");
  return context;
};

export const withVoiceDoubles = () => {
  withSpeechServer();
  beforeEach(() => {
    microphones.length = 0;
    vi.mocked(openCapture).mockReset().mockImplementation(grant);
    vi.stubGlobal("navigator", {});
  });
};
