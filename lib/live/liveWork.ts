import type { BoardEvent, SpeechItem } from "@/lib/inputs/contract";
import { visibleShapes } from "@/lib/inputs/timeline";

export type LiveWork = { events: BoardEvent[]; speech: SpeechItem[] };

export const hasWork = ({ events, speech }: LiveWork): boolean => speech.length > 0 || visibleShapes(events).length > 0;

export const versionOf = ({ events, speech }: LiveWork): string => `${events.length} ${speech.at(-1)?.id ?? ""}`;
