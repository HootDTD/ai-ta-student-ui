import { BOARD } from "./board";
import { COMPOSER } from "./composer";
import { LIVE } from "./live";
import type { Surface } from "./surface";
import { TURN } from "./turn";
import { VOICE } from "./voice";

/** Every state of the inputs, by the folder its pictures go to. */
export const SURFACES: Record<string, Surface[]> = { board: BOARD, composer: COMPOSER, turn: TURN, voice: VOICE, live: LIVE };

export const THEMES = ["light", "dark"] as const;

/** Reduced motion keeps Replying and the outline of Live long enough to be looked at. */
export const motionOf = (group: string) => (group === "live" ? "reduce" : "no-preference");
