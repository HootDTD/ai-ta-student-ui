import type { BoardEvent, Segment } from "@/lib/inputs/contract";

export type TurnClock = { origin: number };

export const startClock = (elapsed: number): TurnClock => ({ origin: performance.now() - elapsed });

export const clockTime = (clock: TurnClock, pageTime: number): number => Math.max(0, Math.round(pageTime - clock.origin));

export const now = (clock: TurnClock): number => clockTime(clock, performance.now());

export const lastTime = (events: BoardEvent[], segments: Segment[]): number =>
  [...events.map(({ t }) => t), ...segments.map(({ t1 }) => t1)].reduce((latest, t) => Math.max(latest, t), 0);
