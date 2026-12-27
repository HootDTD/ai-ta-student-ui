import { Owl } from "@/components/owl/Owl";
import type { OwlPose } from "@/components/owl/owlFrames";
import type { LiveState } from "@/lib/live/presence";
import type { LiveController } from "./useLive";

const LOOKS: Record<LiveState["presence"], { word: string; pose: OwlPose }> = {
  off: { word: "Not following", pose: "sleep" },
  following: { word: "Following", pose: "stand" },
  thinking: { word: "Thinking", pose: "flying" },
  replying: { word: "Replying", pose: "wave" },
};

/** The one switch of Live, and what Hoot is doing in one word. */
export function LivePresenceChip({ live: { presence, press } }: { live: LiveController }) {
  const { word, pose } = LOOKS[presence];
  const isOn = presence !== "off";
  return (
    <button type="button" className="live-chip t-ui" data-on={isOn || undefined} title={isOn ? "Stop Hoot following" : "Let Hoot follow along"} onClick={press}>
      <span className="live-chip__face">
        <Owl pose={pose} size="xs" />
        <span className="live-chip__word" data-widest={LOOKS.following.word}><span className="sr-only">Hoot: </span>{word}</span>
      </span>
    </button>
  );
}
