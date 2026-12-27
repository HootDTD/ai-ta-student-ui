import { type RefObject, useEffect } from "react";
import { useLatest } from "@/lib/inputs/dom/useLatest";
import type { BoardEngine } from "@/lib/whiteboard/board";
import type { Position } from "@/lib/whiteboard/geometry";
import { selectedShapes } from "@/lib/whiteboard/tools/select";
import { PLACING_TOOLS, type ToolId } from "@/lib/whiteboard/tools/tool";
import { hasOpenPopover } from "./hasOpenPopover";

const TOOL_KEYS = new Map<string, ToolId>([
  ["v", "select"],
  ["p", "pen"],
  ["d", "pen"],
  ["e", "eraser"],
  ["r", "rect"],
  ["o", "ellipse"],
  ["a", "arrow"],
  ["l", "line"],
  ["t", "text"],
  ["h", "hand"],
]);
const COMMAND_KEYS = new Map<string, (engine: BoardEngine, shift: boolean) => void>([
  ["z", (engine, shift) => (shift ? engine.redo() : engine.undo())],
  ["y", (engine) => engine.redo()],
  ["a", (engine) => engine.selectAll()],
  ["c", (engine) => engine.copy()],
  ["v", (engine) => engine.paste()],
  ["d", (engine) => engine.duplicate()],
]);
const NUDGES = new Map<string, Position>([
  ["ArrowLeft", [-1, 0]],
  ["ArrowRight", [1, 0]],
  ["ArrowUp", [0, -1]],
  ["ArrowDown", [0, 1]],
]);
const COARSE_NUDGE = 10;

const isWithin = ({ target }: KeyboardEvent, selector: string) =>
  target instanceof Element && target.closest(selector) !== null;

const isInAnotherDialog = ({ target }: KeyboardEvent, canvas: HTMLElement) => {
  const dialog = target instanceof Element ? target.closest("dialog") : null;
  return dialog !== null && canvas.closest("dialog")?.contains(dialog) === false;
};

const runCharacter = (engine: BoardEngine, { key, code, shiftKey }: KeyboardEvent): boolean => {
  const tool = TOOL_KEYS.get(key.toLowerCase());
  if (tool !== undefined) engine.setTool(tool);
  else if (key === "?") engine.setShortcutsOpen(true);
  else if (shiftKey && code === "Digit1") engine.fit();
  else if (shiftKey && code === "Digit0") engine.setZoom(1);
  else return false;
  return true;
};

const pressEnter = (engine: BoardEngine) => {
  const state = engine.read();
  const selected = selectedShapes(state);
  const shape = selected.at(0);
  if (selected.length === 1 && shape?.kind === "text") engine.edit(shape);
  else if (PLACING_TOOLS.includes(state.tool)) engine.placeAtCenter();
};

const runNamed = (engine: BoardEngine, { key, shiftKey }: KeyboardEvent): boolean => {
  const nudge = NUDGES.get(key);
  if (nudge !== undefined) {
    const step = shiftKey ? COARSE_NUDGE : 1;
    engine.nudge(nudge[0] * step, nudge[1] * step);
    return true;
  }
  switch (key) {
    case "Escape":
      engine.stepBack();
      return true;
    case "Backspace":
    case "Delete":
      engine.remove();
      return true;
    case "Enter":
      pressEnter(engine);
      return true;
    default:
      return false;
  }
};

const createHeldHand = (engine: BoardEngine) => {
  let previous: Pick<ReturnType<BoardEngine["read"]>, "tool" | "selection"> | null = null;
  return {
    hold: () => {
      if (previous !== null) return;
      previous = engine.read();
      engine.setTool("hand");
    },
    release: () => {
      if (previous === null) return;
      engine.setTool(previous.tool);
      engine.select(previous.selection);
      previous = null;
    },
  };
};

const listen = (canvas: HTMLElement, engine: BoardEngine, onDone: () => void) => {
  const hand = createHeldHand(engine);
  const listeners = new AbortController();
  const { signal } = listeners;

  const runPlain = (event: KeyboardEvent): boolean => {
    if (hasOpenPopover(canvas)) return false;
    if (isWithin(event, "button") && (event.key === " " || event.key === "Enter")) return false;
    if (event.key === " ") {
      hand.hold();
      return true;
    }
    return runNamed(engine, event) || (engine.read().characterKeys && runCharacter(engine, event));
  };
  const runOnBoard = (event: KeyboardEvent): boolean => {
    if (engine.read().strokeActive || event.altKey) return false;
    if (!event.ctrlKey && !event.metaKey) return runPlain(event);
    const command = COMMAND_KEYS.get(event.key.toLowerCase());
    command?.(engine, event.shiftKey);
    return command !== undefined;
  };
  const run = (event: KeyboardEvent): boolean => {
    if (engine.read().shortcutsOpen) {
      if (event.key === "Escape") engine.setShortcutsOpen(false);
      return false;
    }
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      onDone();
      return true;
    }
    if (!isWithin(event, "input, textarea")) return runOnBoard(event);
    if (event.key === "Escape") canvas.focus({ preventScroll: true });
    return false;
  };

  document.addEventListener("keydown", (event) => {
    if (event.isComposing || canvas.closest("dialog[open]") === null || isInAnotherDialog(event, canvas)) return;
    if (run(event)) event.preventDefault();
  }, { signal });
  document.addEventListener("keyup", ({ key }) => {
    if (key === " ") hand.release();
    if (NUDGES.has(key)) engine.finishNudge();
  }, { signal });
  window.addEventListener("blur", () => {
    hand.release();
    engine.finishNudge();
  }, { signal });
  return () => listeners.abort();
};

export function useShortcuts(canvasRef: RefObject<HTMLElement | null>, engine: BoardEngine, onDone: () => void): void {
  const latestDone = useLatest(onDone);
  useEffect(() => {
    if (canvasRef.current !== null) return listen(canvasRef.current, engine, () => latestDone.current());
  }, [canvasRef, engine, latestDone]);
}
