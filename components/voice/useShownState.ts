import { useEffect, useState } from "react";
import type { VoiceState } from "@/lib/voice/voiceState";

const DELAYS_MS: Partial<Record<VoiceState["name"], number>> = { requesting: 200, connecting: 400, finalising: 400 };

/** A wait is shown only when it lasts; until then the previous state stays, so a quick Stop moves nothing. */
export function useShownState(state: VoiceState): VoiceState {
  const [shown, setShown] = useState(state);
  const delay = DELAYS_MS[state.name];
  if (delay === undefined && shown !== state) setShown(state);
  useEffect(() => {
    if (delay === undefined) return;
    const timer = setTimeout(() => setShown(state), delay);
    return () => clearTimeout(timer);
  }, [state, delay]);
  return shown;
}
