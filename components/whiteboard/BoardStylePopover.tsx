import { Check } from "lucide-react";
import type { ComponentProps } from "react";
import { palette } from "@/lib/whiteboard/palette";
import { strokeWidths } from "@/lib/whiteboard/stroke";
import type { SharedStyle, Style } from "@/lib/whiteboard/tools/tool";
import { BoardButton } from "./BoardButton";
import { BoardPopoverButton } from "./BoardPopoverButton";
import { useBoardSide } from "./useBoardSide";

const COLORS = [
  ["ink", "Ink"], ["grey", "Grey"], ["blue", "Blue"], ["red", "Red"], ["green", "Green"], ["amber", "Amber"], ["violet", "Violet"],
] as const;
const WIDTHS = [["fine", "Fine"], ["medium", "Medium"], ["bold", "Bold"]] as const;

type ChoicesProps = { style: SharedStyle; onChange: (style: Partial<Style>) => void };

function Colors({ style, onChange }: ChoicesProps) {
  const side = useBoardSide();
  return (
    <div role="group" aria-label="Colour" className="board-colors">
      {COLORS.map(([color, name]) => (
        <BoardButton key={color} label={name} aria-pressed={color === style.color} onClick={() => onChange({ color })}>
          <span className="board-swatch" style={{ backgroundColor: palette[color][side] }}>{color === style.color && <Check />}</span>
        </BoardButton>
      ))}
    </div>
  );
}

function Widths({ style, onChange }: ChoicesProps) {
  const side = useBoardSide();
  const color = palette[style.color ?? "ink"];
  const pressedSide = side === "dark" ? "light" : "dark";
  return (
    <div role="group" aria-label="Width" className="board-widths">
      {WIDTHS.map(([width, name]) => (
        <BoardButton key={width} label={name} aria-pressed={width === style.width} onClick={() => onChange({ width })}>
          <svg aria-hidden="true" width="56" height="20" fill="none" strokeLinecap="round">
            <path
              d="M6 14C14 2 22 2 28 10S42 18 50 6"
              stroke={color[width === style.width ? pressedSide : side]}
              strokeWidth={strokeWidths[width]}
            />
          </svg>
        </BoardButton>
      ))}
    </div>
  );
}

type BoardStylePopoverProps = ChoicesProps & { narrow: boolean } & Pick<ComponentProps<typeof BoardButton>, "tabIndex" | "onFocus">;

export function BoardStylePopover({ style, onChange, narrow, ...item }: BoardStylePopoverProps) {
  const side = useBoardSide();
  const choices = { style, onChange };
  return (
    <BoardPopoverButton
      {...item}
      label="Colour"
      title="Colour and width"
      align={narrow ? "screen" : "center"}
      panel={() => <div className="board-style"><Colors {...choices} /><Widths {...choices} /></div>}
    >
      <span className="board-swatch" data-mixed={style.color === null || undefined} style={style.color === null ? undefined : { backgroundColor: palette[style.color][side] }} />
    </BoardPopoverButton>
  );
}
