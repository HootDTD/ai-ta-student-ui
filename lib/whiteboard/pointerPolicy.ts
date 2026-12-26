import type { BoardEvent, Shape } from "@/lib/inputs/contract";
import { visibleShapes } from "@/lib/inputs/timeline";
import type { Position } from "./geometry";
import { commit } from "./scene";
import type { InkShape } from "./stroke";

export type PointerKind = InkShape["input"];
export type PencilMode = boolean | null;

export type PointerStep = {
  phase: "down" | "move" | "up" | "cancel";
  id: number;
  input: PointerKind;
  buttons: number;
  at: Position;
  time: number;
};

type Contact = Pick<PointerStep, "id" | "input" | "time">;
type Grip = { center: Position; spread: number };
type PolicyState = { contact: Contact | null; touches: ReadonlyMap<number, Position> };
type Device = { pencilMode: PencilMode; hasTouch: boolean };

export type Command =
  | { do: "begin"; input: PointerKind; erasing: boolean }
  | { do: "extend" }
  | { do: "finish" }
  | { do: "discard" }
  | { do: "enter-pencil-mode" }
  | { do: "look"; from: Position; to: Position; factor: number };

type Decision = { state: PolicyState; commands: Command[] };

const TIP = 1;
const ERASER_END = 32;
const PALM_MS = 500;
const DRAG_PX: Record<PointerKind, number> = { mouse: 4, pen: 4, touch: 6 };

const NO_TOUCHES: PolicyState["touches"] = new Map();
export const idlePolicy: PolicyState = { contact: null, touches: NO_TOUCHES };

export const isDrag = (input: PointerKind, from: Position, to: Position): boolean =>
  Math.hypot(to[0] - from[0], to[1] - from[1]) >= DRAG_PX[input];

const isRecentTouch = (shape: Shape, t: number) =>
  shape.kind === "ink" && shape.input === "touch" && !shape.carried && shape.points.some(([, , , drawn]) => t - drawn < PALM_MS);

export const removeRecentTouch = (events: BoardEvent[], t: number): BoardEvent[] =>
  visibleShapes(events)
    .filter((shape) => isRecentTouch(shape, t))
    .reduceRight((log, { id }) => commit(log, [{ op: "remove", ids: [id], cause: "undo" }], t), events);

const gripOf = (touches: PolicyState["touches"]): Grip | null => {
  const fingers = [...touches.values()];
  const [a, b] = [fingers.at(0), fingers.at(1)];
  if (a === undefined || b === undefined) return null;
  return {
    center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
    spread: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])),
  };
};

const isErasing = ({ input, buttons }: PointerStep) => input === "pen" && (buttons & ERASER_END) !== 0;

const canDraw = ({ contact }: PolicyState, step: PointerStep) =>
  (contact === null || contact.input === "touch") && (isErasing(step) || (step.buttons & TIP) !== 0);

const pressPenOrMouse = (state: PolicyState, step: PointerStep, { pencilMode, hasTouch }: Device): Decision => {
  if (!canDraw(state, step)) return { state, commands: [] };
  const entersPencilMode = step.input === "pen" && hasTouch && pencilMode === null;
  const commands: Command[] = [];
  if (state.contact !== null) commands.push({ do: entersPencilMode ? "discard" : "finish" });
  if (entersPencilMode) commands.push({ do: "enter-pencil-mode" });
  commands.push({ do: "begin", input: step.input, erasing: isErasing(step) });
  return { state: { contact: step, touches: NO_TOUCHES }, commands };
};

const pressTouch = (state: PolicyState, step: PointerStep, { pencilMode }: Device): Decision => {
  const { contact } = state;
  if (contact !== null && contact.input !== "touch") return { state, commands: [] };
  const touches = new Map(state.touches).set(step.id, step.at);
  if (contact !== null) {
    const isPinch = step.time - contact.time < PALM_MS;
    return { state: { contact: null, touches }, commands: [{ do: isPinch ? "discard" : "finish" }] };
  }
  if (touches.size > 1 || pencilMode === true) return { state: { contact, touches }, commands: [] };
  return { state: { contact: step, touches }, commands: [{ do: "begin", input: "touch", erasing: false }] };
};

const move = (state: PolicyState, step: PointerStep): Decision => {
  if (state.contact?.id === step.id) return { state, commands: [{ do: "extend" }] };
  if (!state.touches.has(step.id)) return { state, commands: [] };
  const touches = new Map(state.touches).set(step.id, step.at);
  const [from, to] = [gripOf(state.touches), gripOf(touches)];
  const commands: Command[] =
    from === null || to === null
      ? []
      : [{ do: "look", from: from.center, to: to.center, factor: to.spread / from.spread }];
  return { state: { ...state, touches }, commands };
};

const lift = (state: PolicyState, step: PointerStep): Decision => {
  const touches = new Map(state.touches);
  touches.delete(step.id);
  if (state.contact?.id !== step.id) return { state: { ...state, touches }, commands: [] };
  const isRejected = step.phase === "cancel" && step.input === "touch";
  return { state: { contact: null, touches }, commands: [{ do: isRejected ? "discard" : "finish" }] };
};

export const decide = (state: PolicyState, step: PointerStep, device: Device): Decision => {
  switch (step.phase) {
    case "down":
      return step.input === "touch" ? pressTouch(state, step, device) : pressPenOrMouse(state, step, device);
    case "move":
      return move(state, step);
    case "up":
    case "cancel":
      return lift(state, step);
  }
};
