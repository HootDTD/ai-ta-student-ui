import { AnimatePresence } from "framer-motion";
import { BoardConsent } from "@/components/whiteboard/BoardConsent";
import type { LiveController } from "./useLive";

/** Shown before Hoot follows for the first time. Its text belongs to the notice version in `lib/live/notice.ts`. */
export function LiveNotice({ live: { asking, accept, decline } }: { live: LiveController }) {
  return (
    <AnimatePresence>
      {asking && (
        <BoardConsent
          title="Let Hoot follow along"
          accept={{ label: "Follow along", onPress: accept }}
          decline={{ label: "Not now", onPress: decline }}
        >
          Hoot will follow your drawing and speech as you work and may reply before you send.
        </BoardConsent>
      )}
    </AnimatePresence>
  );
}
