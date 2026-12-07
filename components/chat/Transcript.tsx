"use client";
import { AnimatePresence, motion } from "framer-motion";
import { DUR } from "@/lib/motion";

export interface TranscriptProps {
  /** Keyed by conversation id so switching chats fades the whole transcript. */
  conversationKey: string;
  /** Current wait sentence for screen readers; empty string when nothing is pending. */
  status: string;
  children: React.ReactNode;
}

/** `.rows` of turns plus the one persistent, initially empty live region for wait stages. */
export function Transcript({ conversationKey, status, children }: TranscriptProps) {
  return <>
    <p className="sr-only" role="status" aria-live="polite">{status}</p>
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={conversationKey} className="rows transcript"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: DUR.swap }}>
        <AnimatePresence initial={false}>{children}</AnimatePresence>
      </motion.div>
    </AnimatePresence>
  </>;
}
