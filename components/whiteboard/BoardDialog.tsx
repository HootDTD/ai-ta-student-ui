import { motion, useIsPresent } from "framer-motion";
import type { ReactNode } from "react";
import { DUR, EASE } from "@/lib/motion";
import { useModalDialog } from "./useModalDialog";

type BoardDialogProps = {
  label: string;
  /** The board's window, or a card above it. */
  layout: "window" | "card";
  onDismiss: () => void;
  /** A press outside the panel. */
  onScrimPress?: () => void;
  children: ReactNode;
};

const LEAVE = { opacity: 0, transition: { duration: DUR.swap } };

export function BoardDialog({ label, layout, onDismiss, onScrimPress, children }: BoardDialogProps) {
  const isPresent = useIsPresent();
  const ref = useModalDialog(isPresent, onDismiss);
  return (
    <dialog ref={ref} aria-label={label} inert={!isPresent} className="board-dialog">
      <motion.div className="board-dialog__scrim" onClick={onScrimPress} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={LEAVE} transition={{ duration: DUR.swap }} />
      <motion.div
        className={`board-dialog__${layout}`}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={LEAVE}
        transition={{ duration: DUR.view, ease: EASE.out }}
      >
        {children}
      </motion.div>
    </dialog>
  );
}
