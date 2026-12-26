import type { BoardEvent, Shape } from "@/lib/inputs/contract";
import { append, visibleShapes } from "@/lib/inputs/timeline";

type Untimed<Event> = Event extends BoardEvent ? Omit<Event, "t"> : never;
export type Change = Untimed<BoardEvent>;

const gestureTime = (events: BoardEvent[], t: number) => Math.max(t, (events.at(-1)?.t ?? -1) + 1);

export const commit = (events: BoardEvent[], changes: Change[], t: number): BoardEvent[] => {
  const time = gestureTime(events, t);
  return changes.map((change): BoardEvent => ({ ...change, t: time })).reduce(append, events);
};

export const addShapes = (events: BoardEvent[], shapes: Shape[], t: number): BoardEvent[] =>
  commit(events, shapes.map((shape) => ({ op: "add", shape })), t);

export const updateShapes = (events: BoardEvent[], shapes: Shape[], t: number): BoardEvent[] => {
  const t1 = gestureTime(events, t);
  return commit(events, shapes.map((shape) => ({ op: "update", id: shape.id, shape: { ...shape, t1 } })), t1);
};

export const eraseShapes = (events: BoardEvent[], ids: string[], t: number): BoardEvent[] =>
  ids.length === 0 ? events : commit(events, [{ op: "remove", ids, cause: "erase" }], t);

export const clearBoard = (events: BoardEvent[], t: number): BoardEvent[] =>
  eraseShapes(events, visibleShapes(events).map(({ id }) => id), t);
