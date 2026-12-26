import {
  Circle, Eraser, Hand, Lock, type LucideIcon, Minus, MousePointer2, MoveUpRight, Pencil, Shapes, Square, Type,
} from "lucide-react";
import type { ComponentProps } from "react";
import { PLACING_TOOLS, type ToolId } from "@/lib/whiteboard/tools/tool";
import { BoardButton } from "./BoardButton";
import { BoardPopoverButton } from "./BoardPopoverButton";

const TOOLS: Record<ToolId, { label: string; keycap: string; Icon: LucideIcon }> = {
  select: { label: "Select", keycap: "V", Icon: MousePointer2 },
  hand: { label: "Hand", keycap: "H", Icon: Hand },
  pen: { label: "Pen", keycap: "P", Icon: Pencil },
  eraser: { label: "Eraser", keycap: "E", Icon: Eraser },
  rect: { label: "Rectangle", keycap: "R", Icon: Square },
  ellipse: { label: "Ellipse", keycap: "O", Icon: Circle },
  arrow: { label: "Arrow", keycap: "A", Icon: MoveUpRight },
  line: { label: "Line", keycap: "L", Icon: Minus },
  text: { label: "Text", keycap: "T", Icon: Type },
};

/** The tools that share one button, the first of them by default. */
export type ToolSlot = readonly [ToolId, ...ToolId[]];

export const SHAPES: ToolSlot = ["rect", "ellipse", "arrow", "line"];

type VariantsProps = { slot: ToolSlot; tool: ToolId; onChoose: (tool: ToolId) => void };

function Variants({ slot, tool, onChoose }: VariantsProps) {
  return (
    <div className="board-menu">
      {slot.map((id) => {
        const { label, keycap, Icon } = TOOLS[id];
        return (
          <button key={id} type="button" className="menu__item" aria-pressed={id === tool} onClick={() => onChoose(id)}>
            <Icon />
            {label}
            <span aria-hidden="true" className="board-menu__key t-label">{keycap}</span>
          </button>
        );
      })}
    </div>
  );
}

const nameOf = (tool: ToolId, isShapes: boolean) => {
  const { label, keycap } = TOOLS[tool];
  return isShapes ? { label: `Shapes, ${label}` } : { label, title: `${label} (${keycap})` };
};

type BoardToolButtonProps = Pick<ComponentProps<typeof BoardButton>, "tabIndex" | "onFocus"> & {
  slot: ToolSlot;
  tool: ToolId;
  keepTool: boolean;
  onPick: (tool: ToolId) => void;
};

export function BoardToolButton({ slot, tool, keepTool, onPick, ...item }: BoardToolButtonProps) {
  const isActive = slot.includes(tool);
  const isShapes = slot === SHAPES;
  const shown = isActive ? tool : slot[0];
  const isChoosing = isShapes && !isActive;
  const Icon = isChoosing ? Shapes : TOOLS[shown].Icon;
  const button = { ...item, ...(isChoosing ? { label: "Shapes" } : nameOf(shown, isShapes)), "aria-pressed": isActive };
  const hasVariants = slot.length > 1;
  const face = (
    <>
      <Icon />
      {hasVariants && <span aria-hidden="true" className="board-btn__more" />}
      {keepTool && isActive && PLACING_TOOLS.includes(tool) && <span className="board-btn__lock"><Lock /></span>}
    </>
  );
  const pick = () => onPick(shown);

  if (!hasVariants) return <BoardButton {...button} onClick={pick}>{face}</BoardButton>;
  return (
    <BoardPopoverButton
      {...button}
      onPress={isActive || isChoosing ? undefined : pick}
      panel={(close) => (
        <Variants
          slot={slot}
          tool={tool}
          onChoose={(chosen) => {
            onPick(chosen);
            close();
          }}
        />
      )}
    >
      {face}
    </BoardPopoverButton>
  );
}
