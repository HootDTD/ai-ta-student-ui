import { useState } from "react";
import { shownStyle } from "@/lib/whiteboard/tools/select";
import { BoardStylePopover } from "./BoardStylePopover";
import { BoardToolButton, SHAPES, type ToolSlot } from "./BoardToolButton";
import { BoardUndoRedo } from "./BoardUndoRedo";
import type { useBoard } from "./useBoard";
import { useToolbarKeys } from "./useToolbarKeys";

const SLOTS: ToolSlot[] = [["select", "hand"], ["pen"], ["eraser"], ["rect"], ["ellipse"], ["arrow", "line"], ["text"]];
const NARROW_SLOTS: ToolSlot[] = [["select", "hand"], ["pen"], ["eraser"], SHAPES, ["text"]];

const Divider = () => <span aria-hidden="true" className="board-strip__divider" />;

type BoardToolStripProps = Pick<ReturnType<typeof useBoard>, "engine" | "tool" | "shapes" | "selection" | "style" | "keepTool" | "canUndo" | "canRedo"> & {
  narrow: boolean;
};

export function BoardToolStrip({ engine, tool, keepTool, canUndo, canRedo, narrow, ...board }: BoardToolStripProps) {
  const ref = useToolbarKeys();
  const [focused, setFocused] = useState("pen");
  const slots = narrow ? NARROW_SLOTS : SLOTS;
  const items = [...slots.map(([first]) => first), "style", ...(narrow ? [] : ["undo", "redo"])];
  const tabStop = items.includes(focused) ? focused : "pen";
  const item = (id: string) => ({ tabIndex: id === tabStop ? 0 : -1, onFocus: () => setFocused(id) });
  return (
    <div ref={ref} role="toolbar" aria-label="Drawing tools" className="board-strip board-panel">
      {slots.map((slot) => (
        <BoardToolButton key={slot.join()} {...item(slot[0])} slot={slot} tool={tool} keepTool={keepTool} onPick={engine.setTool} />
      ))}
      <Divider />
      <BoardStylePopover {...item("style")} style={shownStyle(board)} onChange={engine.setStyle} narrow={narrow} />
      {!narrow && (
        <>
          <Divider />
          <BoardUndoRedo engine={engine} canUndo={canUndo} canRedo={canRedo} item={item} />
        </>
      )}
    </div>
  );
}
