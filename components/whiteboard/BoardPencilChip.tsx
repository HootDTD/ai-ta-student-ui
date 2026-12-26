import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { DUR } from "@/lib/motion";
import type { PencilMode } from "@/lib/whiteboard/pointerPolicy";

const NOTICE_MS = 4_000;

function useNewPencilMode(pencilMode: PencilMode): boolean {
  const [wasUndecided] = useState(pencilMode === null);
  const [expired, setExpired] = useState(false);
  const isNew = wasUndecided && pencilMode === true;
  useEffect(() => {
    if (!isNew) return;
    const timer = setTimeout(() => setExpired(true), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [isNew]);
  return isNew && !expired;
}

type BoardPencilChipProps = { pencilMode: PencilMode; onUseFinger: () => void };

export function BoardPencilChip({ pencilMode, onUseFinger }: BoardPencilChipProps) {
  const isShown = useNewPencilMode(pencilMode);
  return (
    <AnimatePresence>
      {isShown && (
        <motion.div
          role="status"
          className="board-panel board-note t-ui"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DUR.swap }}
        >
          <span className="board-note__text">Drawing with pencil only</span>
          <button type="button" className="board-note__action" onClick={onUseFinger}><span className="link link--ui link--strong">Use finger too</span></button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
