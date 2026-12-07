"use client";
import { AnimatePresence, motion, useIsPresent } from "framer-motion";
import { forwardRef } from "react";
import { DUR, EASE } from "@/lib/motion";

const Line = forwardRef<HTMLSpanElement, { text: string }>(function Line({ text }, ref) {
  const present = useIsPresent();
  return <motion.span ref={ref} aria-hidden={present ? undefined : true}
    initial={{ y: "100%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "-100%", opacity: 0 }}
    transition={{ duration: DUR.roll, ease: EASE.out }}>{text}</motion.span>;
});
export function RollingLine({ text }: { text: string }) {
  return <span className="roll"><AnimatePresence mode="popLayout" initial={false}><Line key={text} text={text} /></AnimatePresence></span>;
}
