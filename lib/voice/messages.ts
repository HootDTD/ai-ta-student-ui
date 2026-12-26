import type { Signal } from "./recording";
import type { PauseReason, VoiceState } from "./voiceState";

export type FailedState = Extract<VoiceState, { name: "failed" }>;
type Browser = Pick<Navigator, "userAgent" | "maxTouchPoints">;
type FailureMessage = { text: string; retry: "Try again" | "Resume" | null };

const SAFARI = /Version\/[\d.]+ (Mobile\/\w+ )?Safari\//;

const STATUS: Record<Exclude<VoiceState["name"], "listening" | "paused">, string> = {
  idle: "",
  requesting: "Waiting for microphone permission",
  connecting: "Starting",
  reconnecting: "Reconnecting. Still\u00a0recording.",
  finalising: "Finishing transcript",
  limit_reached: "Recording stopped at 10 minutes. Your\u00a0words\u00a0are\u00a0kept.",
  failed: "",
};

const PAUSED: Record<PauseReason, string> = {
  student: "Paused",
  hidden: "Paused because you left this tab",
  inactive: "Paused because nothing was heard for 2 minutes",
  muted: "Paused because the microphone was muted",
  ended: "Paused because the microphone was disconnected",
  suspended: "Paused because the browser stopped the audio",
};

const FAILURES: Record<Exclude<FailedState["failure"], "blocked" | "connection_lost">, FailureMessage> = {
  no_microphone: { text: "No microphone found. Connect one, or type your question.", retry: "Try again" },
  in_use: { text: "Another app may be using the microphone. Close it, then try again.", retry: "Try again" },
  load_failed: { text: "Speech couldn't start. Check your connection, then try again.", retry: "Try again" },
  no_speech: { text: "No speech detected. Check your microphone, then try again.", retry: "Try again" },
  unsupported: { text: "Speech isn't available in this browser. Typing and the whiteboard still work.", retry: null },
  unavailable: { text: "Speech is unavailable right now. Typing and the whiteboard still work.", retry: null },
  busy: { text: "Speech is busy. Try again in a minute.", retry: null },
  incomplete: { text: "The last few words may be missing.", retry: null },
};

export const NO_INPUT = "The microphone is silent. Check that it isn't muted.";

export const formatDuration = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export const statusText = (state: VoiceState): string => {
  if (state.name === "listening") return state.lastMinute ? "Listening. 1\u00a0minute\u00a0left" : "Listening";
  return state.name === "paused" ? PAUSED[state.reason] : STATUS[state.name];
};

export const hintText = (signal: Signal): string => {
  switch (signal) {
    case "quiet":
      return "Too quiet to hear. Move closer to the microphone.";
    case "long_silence":
      return "Still listening. Take your time.";
    case "inactivity_warning":
      return "Still there? Recording pauses in 30 seconds.";
    case "listening":
    case "no_input":
    case "inactive":
      return "";
  }
};

const blockedAdvice = ({ userAgent, maxTouchPoints }: Browser): string => {
  if (!SAFARI.test(userAgent)) return "Allow it in your browser's site settings.";
  return maxTouchPoints > 0
    ? "Tap the page menu in the address bar, then Website Settings, and allow Microphone."
    : "Open Safari, Settings for This Website, and allow Microphone.";
};

export const failureMessage = (state: FailedState, browser: Browser): FailureMessage => {
  if (state.failure === "blocked") {
    return { text: `Microphone access is blocked. ${blockedAdvice(browser)}`, retry: "Try again" };
  }
  if (state.failure === "connection_lost") {
    const text = `Connection lost at ${formatDuration(state.atSecond)}. Everything before that is saved.`;
    return { text, retry: "Resume" };
  }
  return FAILURES[state.failure];
};
