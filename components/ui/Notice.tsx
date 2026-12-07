"use client";
import { motion, useReducedMotion } from "framer-motion";
import { DUR } from "@/lib/motion";
export interface NoticeProps {
  tone?: "danger" | "warning" | "success" | "neutral";
  label?: string;
  title?: string;
  role?: "alert" | "status" | "note";
  children: React.ReactNode;
  /** false: no own fold — the caller folds a wrapper (so margins/padding sit inside the moving box). */
  fold?: boolean;
}
export function Notice({ tone = "neutral", label, title, role, children, fold = true }: NoticeProps) {
  const folded = useReducedMotion() ? { opacity: 0 } : { opacity: 0, height: 0 };
  return <motion.div className="notice fold" data-tone={tone} role={role} initial={fold ? folded : false}
    animate={{ height: "auto", opacity: 1 }} exit={fold ? folded : undefined} transition={{ duration: DUR.fold }}>
    {label && <span className="t-label">{label}</span>}{title && <strong className="notice__title">{title}</strong>}{children}
  </motion.div>;
}
