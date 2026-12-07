"use client";
import { MotionConfig } from "framer-motion";
import { DUR, EASE } from "@/lib/motion";

export function MotionRoot({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user" transition={{ duration: DUR.swap, ease: EASE.std }}>{children}</MotionConfig>;
}
