import type { BoardEvent, Shape } from "@/lib/inputs/contract";
import { type Change, commit } from "./scene";

type Entry = { undo: Change[]; redo: Change[] };
type History = { undoable: Entry[]; redoable: Entry[] };

const gestures = (events: BoardEvent[]): BoardEvent[][] => {
  const groups: BoardEvent[][] = [];
  for (const event of events) {
    const current = groups.at(-1);
    if (current?.[0]?.t === event.t) current.push(event);
    else groups.push([event]);
  }
  return groups;
};

const changeKey = (change: Change): string => {
  switch (change.op) {
    case "add":
    case "update":
      return `${change.op} ${change.shape.id} ${change.shape.t1}`;
    case "remove":
      return `remove ${change.cause} ${change.ids.join(" ")}`;
    case "restore":
      return `restore ${change.ids.join(" ")}`;
  }
};

const isSame = (gesture: Change[], expected: Change[] | undefined) =>
  expected !== undefined && gesture.map(changeKey).join("\n") === expected.map(changeKey).join("\n");

const inverse = (change: Change, shapes: Map<string, Shape>): Change => {
  switch (change.op) {
    case "add":
      return { op: "remove", ids: [change.shape.id], cause: "undo" };
    case "restore":
      return { op: "remove", ids: change.ids, cause: "undo" };
    case "remove":
      return { op: "restore", ids: change.ids };
    case "update": {
      const shape = shapes.get(change.id);
      if (shape === undefined) throw new Error(`Board log changes shape ${change.id} before adding it`);
      return { op: "update", id: change.id, shape };
    }
  }
};

const repeat = (change: Change): Change =>
  change.op === "add" ? { op: "restore", ids: [change.shape.id] } : change;

const isCarriedOver = (gesture: Change[]) => gesture.every((change) => change.op === "add" && change.shape.carried);

export const readHistory = (events: BoardEvent[]): History => {
  const shapes = new Map<string, Shape>();
  const undoable: Entry[] = [];
  const redoable: Entry[] = [];

  for (const gesture of gestures(events)) {
    const lastDone = undoable.at(-1);
    const lastUndone = redoable.at(-1);
    if (lastDone !== undefined && isSame(gesture, lastDone.undo)) {
      undoable.pop();
      redoable.push(lastDone);
    } else if (lastUndone !== undefined && isSame(gesture, lastUndone.redo)) {
      redoable.pop();
      undoable.push(lastUndone);
    } else if (!isCarriedOver(gesture)) {
      undoable.push({ undo: gesture.map((change) => inverse(change, shapes)), redo: gesture.map(repeat) });
      redoable.length = 0;
    }
    for (const change of gesture) {
      if (change.op === "add" || change.op === "update") shapes.set(change.shape.id, change.shape);
    }
  }
  return { undoable, redoable };
};

export const undo = (events: BoardEvent[], t: number): BoardEvent[] =>
  commit(events, readHistory(events).undoable.at(-1)?.undo ?? [], t);

export const redo = (events: BoardEvent[], t: number): BoardEvent[] =>
  commit(events, readHistory(events).redoable.at(-1)?.redo ?? [], t);
