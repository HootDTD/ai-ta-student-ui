import type { CaptureFailure, Interruption } from "./capture";
import type { Signal } from "./recording";
import type { TokenFailure } from "./speechToken";

export type PauseReason = "student" | "hidden" | "inactive" | Interruption;

export type VoiceState =
  | { name: "idle" | "requesting" | "connecting" | "reconnecting" | "finalising" | "limit_reached" }
  | { name: "listening"; signal: Signal; lastMinute: boolean }
  | { name: "paused"; reason: PauseReason }
  | { name: "failed"; failure: CaptureFailure | Exclude<TokenFailure, "connection_lost"> | "no_speech" | "incomplete" }
  | { name: "failed"; failure: "connection_lost"; atSecond: number };

export type VoiceProgress = { seconds: number; caption: string; outstanding: boolean; speaking: boolean };

/** The microphone is live. */
export const isRecording = ({ name }: VoiceState): boolean => name === "listening" || name === "reconnecting";

const OPEN: VoiceState["name"][] = ["connecting", "listening", "reconnecting", "paused", "finalising"];

export const isSessionOpen = ({ name }: VoiceState): boolean => OPEN.includes(name);
