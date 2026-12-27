import { type RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { acceptNotice, forgetNotice, isNoticeAccepted, subscribeToNotice } from "@/lib/voice/notice";
import type { VoiceState } from "@/lib/voice/voiceState";
import type { VoiceController } from "./useVoice";

export type VoiceControls = {
  available: boolean;
  /** The first-use notice is open. */
  asking: boolean;
  micRef: RefObject<HTMLButtonElement | null>;
  press: () => void;
  /** For a control that disappears when it is pressed: focus goes to the mic. */
  pressAndFocusMic: () => void;
  accept: () => void;
  decline: () => void;
  turnOff: () => void;
};

export const isMicrophoneWanted = ({ name }: VoiceState): boolean =>
  name === "requesting" || name === "connecting" || name === "listening" || name === "reconnecting";

/** What the mic does when pressed, Alt+M, and the acceptance of the notice. */
export function useVoiceControls({ state, start, stop }: VoiceController, offered: boolean): VoiceControls {
  const accepted = useSyncExternalStore(subscribeToNotice, isNoticeAccepted, () => false);
  const [asking, setAsking] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const micRef = useRef<HTMLButtonElement>(null);
  if (!unsupported && state.name === "failed" && state.failure === "unsupported") setUnsupported(true);
  const available = offered && !unsupported;

  const press = () => {
    if (!available || state.name === "finalising") return;
    if (isMicrophoneWanted(state)) void stop();
    else if (accepted) void start();
    else setAsking(true);
  };

  useEffect(() => {
    // Without speech the key is the student's own: on a Mac, Option+M types µ.
    if (!available) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.code !== "KeyM") return;
      event.preventDefault();
      if (!event.repeat) press();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return {
    available,
    asking,
    micRef,
    press,
    pressAndFocusMic: () => {
      press();
      micRef.current?.focus();
    },
    accept: () => {
      acceptNotice();
      setAsking(false);
      void start();
    },
    decline: () => setAsking(false),
    turnOff: () => {
      forgetNotice();
      void stop();
      micRef.current?.focus();
    },
  };
}
