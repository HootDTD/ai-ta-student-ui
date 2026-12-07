// lib/motion.ts
export const DUR = { swap: 0.16, fold: 0.18, roll: 0.28, view: 0.22, page: 0.36, rail: 0.32, fill: 0.6 } as const;
export const EASE = { std: [0.25, 0.1, 0.25, 1], out: [0.22, 1, 0.36, 1] } as const;
export const STAGGER = 0.04;
export const CELEBRATION_MS = 3600;            // single source for the running-head hold
export const OWL_FRAME_MS = 320;            // landing hold (one wingbeat of the 1280ms flight loop)
