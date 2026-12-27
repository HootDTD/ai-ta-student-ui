import { z } from "zod";
import { createAudioClock } from "./audioClock";

const chunkSchema = z.object({
  samples: z.instanceof(Float32Array),
  startFrame: z.number(),
  endFrame: z.number(),
  rms: z.number(),
  speechBand: z.number(),
});

export type AudioChunk = z.infer<typeof chunkSchema>;
export type CaptureFailure = "blocked" | "no_microphone" | "in_use" | "unsupported" | "load_failed";
export type Interruption = "muted" | "ended" | "suspended";
export type Capture = { pageTime: (frame: number) => number; setPaused: (paused: boolean) => void };

type CaptureResult = { ok: true; capture: Capture } | { ok: false; reason: CaptureFailure | "stopped" };
type CaptureListeners = {
  /** The student allowed the microphone; the audio code may still be loading. */
  onGranted: () => void;
  onChunk: (chunk: AudioChunk) => void;
  onInterrupted: (interruption: Interruption) => void;
};

const MICROPHONE_FAILURES = new Map<string, CaptureFailure>([
  ["NotAllowedError", "blocked"],
  ["NotFoundError", "no_microphone"],
  ["NotReadableError", "in_use"],
  ["AbortError", "in_use"],
  ["SecurityError", "unsupported"],
]);

export const microphoneFailure = (error: unknown): CaptureFailure => {
  const failure = error instanceof DOMException ? MICROPHONE_FAILURES.get(error.name) : undefined;
  if (failure === undefined) throw error;
  return failure;
};

const isSupported = () => "mediaDevices" in navigator && "AudioWorkletNode" in window;

const requestMicrophone = async (onGranted: () => void, signal: AbortSignal): Promise<MediaStream | CaptureFailure> => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const stopTracks = () => stream.getTracks().forEach((track) => track.stop());
    if (signal.aborted) stopTracks();
    else onGranted();
    signal.addEventListener("abort", stopTracks);
    return stream;
  } catch (error) {
    return microphoneFailure(error);
  }
};

const loadWorklet = async (context: AudioContext): Promise<"loaded" | CaptureFailure> => {
  try {
    await context.audioWorklet.addModule("/worklets/pcm-capture.js");
    return "loaded";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "load_failed";
    throw error;
  }
};

const connect = (
  context: AudioContext,
  stream: MediaStream,
  { onChunk, onInterrupted }: CaptureListeners,
  signal: AbortSignal,
): Capture => {
  const clock = createAudioClock(context.sampleRate);
  const node = new AudioWorkletNode(context, "pcm-capture", { channelCount: 1, channelCountMode: "explicit" });
  let paused = false;

  const receive = ({ data }: MessageEvent<unknown>) => {
    const chunk = chunkSchema.parse(data);
    clock.observe(chunk.endFrame, performance.now());
    if (!paused) onChunk(chunk);
  };
  const followContext = () => {
    if (context.state === "running") clock.reset();
    else onInterrupted("suspended");
  };

  node.port.addEventListener("message", receive, { signal });
  node.port.start();
  context.addEventListener("statechange", followContext, { signal });
  for (const track of stream.getAudioTracks()) {
    track.addEventListener("mute", () => onInterrupted("muted"), { signal });
    track.addEventListener("ended", () => onInterrupted("ended"), { signal });
  }
  context.createMediaStreamSource(stream).connect(node).connect(context.destination);

  return {
    pageTime: clock.pageTime,
    setPaused: (next) => {
      paused = next;
      for (const track of stream.getAudioTracks()) track.enabled = !next;
    },
  };
};

const open = async (context: AudioContext, listeners: CaptureListeners, signal: AbortSignal): Promise<CaptureResult> => {
  const [stream, worklet] = await Promise.all([requestMicrophone(listeners.onGranted, signal), loadWorklet(context), context.resume()]);
  if (typeof stream === "string") return { ok: false, reason: stream };
  if (worklet !== "loaded") return { ok: false, reason: worklet };
  await context.resume();
  return { ok: true, capture: connect(context, stream, listeners, signal) };
};

export const openCapture = async (listeners: CaptureListeners, signal: AbortSignal): Promise<CaptureResult> => {
  if (!isSupported()) return { ok: false, reason: "unsupported" };
  const context = new AudioContext();
  const session = new AbortController();
  session.signal.addEventListener("abort", () => void context.close());
  signal.addEventListener("abort", () => session.abort(), { signal: session.signal });
  try {
    const result = await open(context, listeners, session.signal);
    if (signal.aborted) return { ok: false, reason: "stopped" };
    if (!result.ok) session.abort();
    return result;
  } catch (error) {
    if (signal.aborted) return { ok: false, reason: "stopped" };
    session.abort();
    throw error;
  }
};
