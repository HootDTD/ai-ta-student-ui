import type { BoardEvent } from "@/lib/inputs/contract";
import { type TurnClock, now } from "@/lib/inputs/timeline";
import type { BoardState, BoardStore } from "./boardStore";
import { addShapes, eraseShapes, updateShapes } from "./scene";
import type { TextShape } from "./tools/tool";

const isBlank = ({ text }: TextShape) => text.trim() === "";

const saveText = ({ events, shapes }: BoardState, written: TextShape, t: number): BoardEvent[] => {
  const original = shapes.find(({ id }) => id === written.id);
  if (original === undefined) return isBlank(written) ? events : addShapes(events, [{ ...written, t1: t }], t);
  if (isBlank(written)) return eraseShapes(events, [written.id], t);
  return original.kind === "text" && original.text === written.text ? events : updateShapes(events, [written], t);
};

export const createTextCommands = ({ read, change, log }: BoardStore, clock: TurnClock) => ({
  edit: (editing: TextShape) => change({ editing, selection: [] }),
  write: (content: Pick<TextShape, "text" | "w" | "h">) => {
    const { editing } = read();
    if (editing !== null) change({ editing: { ...editing, ...content } });
  },
  finishText: () => {
    const { editing, keepTool, tool } = read();
    if (editing === null) return;
    change({ editing: null });
    log(saveText(read(), editing, now(clock)));
    if (!keepTool || tool === "select") change({ tool: "select", selection: isBlank(editing) ? [] : [editing.id] });
  },
});
