"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { DUR } from "@/lib/motion";

/** Content that opens and closes by its own height, so what is around it moves instead of jumping. */
export function Fold({ open, children }: { open: boolean; children: ReactNode }) {
  const closed = useReducedMotion() ? { opacity: 0 } : { height: 0, opacity: 0 };
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div className="fold" initial={closed} animate={{ height: "auto", opacity: 1 }} exit={closed} transition={{ duration: DUR.fold }}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
