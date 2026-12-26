import type { SpeechTokenRequest } from "@/lib/inputs/contract";

const STORAGE_KEY = "hoot_voice_notice";
const VERSION: SpeechTokenRequest["notice"] = "voice-2";

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export const subscribeToNotice = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const isNoticeAccepted = () => localStorage.getItem(STORAGE_KEY) === VERSION;

export const acceptNotice = () => {
  localStorage.setItem(STORAGE_KEY, VERSION);
  notify();
};

export const forgetNotice = () => {
  localStorage.removeItem(STORAGE_KEY);
  notify();
};
