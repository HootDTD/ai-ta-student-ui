import { type RefObject, useEffect } from "react";
import type { BoardEngine } from "@/lib/whiteboard/board";
import type { Position } from "@/lib/whiteboard/geometry";
import { type Command, type PointerKind, type PointerStep, decide, idlePolicy } from "@/lib/whiteboard/pointerPolicy";
import { type Reading, predictedReadings, recordedReadings } from "@/lib/whiteboard/pointerReadings";
import { toBoard } from "@/lib/whiteboard/tools/hand";
import type { Sample } from "@/lib/whiteboard/tools/tool";
import { hasOpenPopover } from "./hasOpenPopover";

const PHASES = { pointerdown: "down", pointermove: "move", pointerup: "up", pointercancel: "cancel" } as const;

const kindOf = ({ pointerType }: PointerEvent): PointerKind =>
  pointerType === "pen" || pointerType === "touch" ? pointerType : "mouse";

export const canvasPoint = (canvas: HTMLElement, [x, y]: Position): Position => {
  const { left, top, width, height } = canvas.getBoundingClientRect();
  return [((x - left) * canvas.clientWidth) / width, ((y - top) * canvas.clientHeight) / height];
};

const connect = (canvas: HTMLCanvasElement, engine: BoardEngine) => {
  let policy = idlePolicy;

  const sampleOf = ({ clientX, clientY, pressure, timeStamp, shiftKey }: Reading): Sample => {
    const client = [clientX, clientY] as const;
    const at = toBoard(engine.read().view, canvasPoint(canvas, client));
    return { at, client, pressure, t: engine.timeOf(timeStamp), shift: shiftKey };
  };

  const run = (command: Command, event: PointerEvent) => {
    switch (command.do) {
      case "begin":
        canvas.setPointerCapture(event.pointerId);
        return engine.begin(command.input, command.erasing, sampleOf(event));
      case "extend":
        return engine.extend(recordedReadings(event).map(sampleOf), predictedReadings(event).map(sampleOf));
      case "finish":
        return engine.finish(engine.timeOf(event.timeStamp));
      case "discard":
        return engine.discard();
      case "enter-pencil-mode":
        return engine.enterPencilMode(engine.timeOf(event.timeStamp));
      case "look":
        return engine.look(canvasPoint(canvas, command.from), canvasPoint(canvas, command.to), command.factor);
    }
  };

  return (phase: PointerStep["phase"], event: PointerEvent) => {
    const step: PointerStep = {
      phase,
      id: event.pointerId,
      input: kindOf(event),
      buttons: event.buttons,
      at: [event.clientX, event.clientY],
      time: event.timeStamp,
    };
    const device = { pencilMode: engine.read().pencilMode, hasTouch: navigator.maxTouchPoints > 0 };
    const { state, commands } = decide(policy, step, device);
    policy = state;
    commands.forEach((command) => run(command, event));
  };
};

export function usePointerInput(canvasRef: RefObject<HTMLCanvasElement | null>, engine: BoardEngine): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const receive = connect(canvas, engine);
    const listeners = new AbortController();
    const { signal } = listeners;
    canvas.addEventListener("focus", ({ relatedTarget }) => {
      if (relatedTarget instanceof HTMLTextAreaElement) return;
      canvas.toggleAttribute("data-ringless", !canvas.matches(":focus-visible"));
    }, { signal });
    canvas.addEventListener("pointerdown", (event) => {
      const closesPopover = hasOpenPopover(canvas);
      canvas.focus({ preventScroll: true });
      canvas.toggleAttribute("data-ringless", true);
      if (!closesPopover) receive("down", event);
    }, { signal });
    for (const type of ["pointermove", "pointerup", "pointercancel"] as const) {
      canvas.addEventListener(type, (event) => receive(PHASES[type], event), { signal });
    }
    canvas.focus({ preventScroll: true });
    return () => listeners.abort();
  }, [canvasRef, engine]);
}
