import { type RefObject, useLayoutEffect, useRef } from "react";
import type { BoardEngine } from "@/lib/whiteboard/board";
import type { Position } from "@/lib/whiteboard/geometry";
import { type TextMeasurer, measureText } from "@/lib/whiteboard/render";

export const PADDING_PX = 6;

const GAP_PX = 24;

type Writing = { engine: BoardEngine; id: string; measurer: TextMeasurer; text: string; fontSize: number; clearBottom: number };

export function useTextField(
  fieldRef: RefObject<HTMLTextAreaElement | null>,
  { engine, id, measurer, text, fontSize, clearBottom }: Writing,
): void {
  const panned = useRef<Position>([0, 0]);

  useLayoutEffect(() => {
    const field = fieldRef.current;
    field?.focus({ preventScroll: true });
    field?.setSelectionRange(field.value.length, field.value.length);
    return () => {
      const { scale } = engine.read().view;
      engine.look([0, 0], [panned.current[0] * scale, panned.current[1] * scale], 1);
      panned.current = [0, 0];
      engine.revealWritten(id);
    };
  }, [fieldRef, engine, id]);

  useLayoutEffect(() => {
    const [field, viewport] = [fieldRef.current, window.visualViewport];
    const area = field?.offsetParent;
    if (!field || !area || viewport === null) return;
    const reveal = () => {
      const { left, bottom } = field.getBoundingClientRect();
      const paper = area.getBoundingClientRect();
      const { scale } = engine.read().view;
      const [x, y] = panned.current;
      const written = text.slice(0, field.selectionEnd);
      const line = written.slice(written.lastIndexOf("\n") + 1);
      const caret = left + PADDING_PX + measureText(measurer, line, fontSize).w;
      const hiddenLeft = Math.max(caret - GAP_PX - paper.left, -x * scale);
      const dx = Math.max(caret + GAP_PX - paper.right, Math.min(0, hiddenLeft));
      const dy = Math.max(0, bottom + GAP_PX - Math.min(viewport.offsetTop + viewport.height, paper.top + clearBottom));
      if (dx === 0 && dy === 0) return;
      engine.look([0, 0], [-dx, -dy], 1);
      panned.current = [x + dx / scale, y + dy / scale];
    };
    reveal();
    viewport.addEventListener("resize", reveal);
    viewport.addEventListener("scroll", reveal);
    document.addEventListener("selectionchange", reveal);
    return () => {
      viewport.removeEventListener("resize", reveal);
      viewport.removeEventListener("scroll", reveal);
      document.removeEventListener("selectionchange", reveal);
    };
  }, [fieldRef, engine, measurer, text, fontSize, clearBottom]);
}
