import { Ellipsis } from "lucide-react";
import { BoardPopoverButton } from "./BoardPopoverButton";
import { BoardSwitch } from "./BoardSwitch";
import type { useBoard } from "./useBoard";

type BoardMoreMenuProps = Pick<ReturnType<typeof useBoard>, "engine" | "shapes" | "pencilMode" | "keepTool">;

export function BoardMoreMenu({ engine, shapes, pencilMode, keepTool }: BoardMoreMenuProps) {
  return (
    <BoardPopoverButton
      align="end"
      label="More"
      panel={(close) => {
        const closingAfter = (action: () => void) => () => {
          action();
          close();
        };
        return (
          <div className="board-menu">
            <button type="button" className="menu__item" aria-disabled={shapes.length === 0} onClick={closingAfter(engine.clear)}>Clear board</button>
            <button type="button" className="menu__item" onClick={closingAfter(engine.fit)}>Zoom to fit</button>
            <BoardSwitch label="Draw with finger" checked={pencilMode !== true} onChange={(finger) => engine.setPencilMode(!finger)} />
            <BoardSwitch label="Keep tool after drawing" checked={keepTool} onChange={engine.setKeepTool} />
            <button type="button" className="menu__item" onClick={closingAfter(() => engine.setShortcutsOpen(true))}>Keyboard shortcuts</button>
          </div>
        );
      }}
    >
      <Ellipsis />
    </BoardPopoverButton>
  );
}
