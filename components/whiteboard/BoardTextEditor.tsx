import { useRef, useState } from "react";
import type { BoardEngine } from "@/lib/whiteboard/board";
import { palette } from "@/lib/whiteboard/palette";
import { measureText } from "@/lib/whiteboard/render";
import { toScreen } from "@/lib/whiteboard/tools/hand";
import type { TextShape, View } from "@/lib/whiteboard/tools/tool";
import { useBoardSide } from "./useBoardSide";
import { PADDING_PX, useTextField } from "./useTextField";

const MIN_FONT_PX = 16;

const openMeasurer = () => {
  const context = document.createElement("canvas").getContext("2d");
  if (context === null) throw new Error("The browser refused a canvas to measure text");
  context.textBaseline = "middle";
  return context;
};

type BoardTextEditorProps = { engine: BoardEngine; shape: TextShape; view: View; clearBottom: number };

export function BoardTextEditor({ engine, shape, view, clearBottom }: BoardTextEditorProps) {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const side = useBoardSide();
  const [measurer] = useState(openMeasurer);
  const fontSize = Math.max(MIN_FONT_PX, shape.size * view.scale);
  useTextField(fieldRef, { engine, id: shape.id, measurer, text: shape.text, fontSize, clearBottom });
  const { w, h } = measureText(measurer, shape.text, fontSize);
  const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = measurer.measureText("");
  const [left, top] = toScreen(view, [shape.x, shape.y]);
  return (
    <textarea
      ref={fieldRef}
      aria-label="Text on the board"
      autoCapitalize="none"
      wrap="off"
      value={shape.text}
      onChange={({ target: { value } }) => engine.write({ text: value, ...measureText(measurer, value, shape.size) })}
      onBlur={engine.finishText}
      style={{
        left: left - PADDING_PX,
        top: top + (descent - ascent) / 2,
        width: w + 2 * PADDING_PX,
        paddingInline: PADDING_PX,
        height: h,
        fontSize,
        color: palette[shape.color][side],
      }}
      className="board-text"
    />
  );
}
