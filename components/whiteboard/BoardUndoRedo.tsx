import { Redo2, Undo2 } from "lucide-react";
import type { ComponentProps } from "react";
import { BoardButton } from "./BoardButton";
import { MOD, REDO } from "./shortcutKeys";
import type { useBoard } from "./useBoard";

type BoardUndoRedoProps = Pick<ReturnType<typeof useBoard>, "engine" | "canUndo" | "canRedo"> & {
  item?: (id: string) => Pick<ComponentProps<typeof BoardButton>, "tabIndex" | "onFocus">;
};

export function BoardUndoRedo({ engine, canUndo, canRedo, item }: BoardUndoRedoProps) {
  return (
    <>
      <BoardButton {...item?.("undo")} label="Undo" title={`Undo (${MOD} Z)`} aria-disabled={!canUndo} onClick={engine.undo}>
        <Undo2 />
      </BoardButton>
      <BoardButton {...item?.("redo")} label="Redo" title={`Redo (${REDO})`} aria-disabled={!canRedo} onClick={engine.redo}>
        <Redo2 />
      </BoardButton>
    </>
  );
}
