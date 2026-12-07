"use client";
import { AnimatePresence, motion } from "framer-motion";
import { DUR } from "@/lib/motion";

export interface JumpToLatestProps { visible: boolean; onJump: () => void }

export function JumpToLatest({ visible, onJump }: JumpToLatestProps) {
  return <AnimatePresence>{visible && <motion.div className="jump-latest" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
    exit={{ opacity: 0 }} transition={{ duration: DUR.swap }}>
    <button type="button" className="link link--ui" onClick={onJump}>Jump to latest ↓</button>
  </motion.div>}</AnimatePresence>;
}
