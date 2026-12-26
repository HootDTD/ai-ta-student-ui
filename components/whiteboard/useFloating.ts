import { type RefObject, useEffect, useRef } from "react";
import type { BoardEngine } from "@/lib/whiteboard/board";
import { isNear } from "@/lib/whiteboard/nearness";

const RESTORE_MS = 600;
const PALM_MS = 300;

const yieldToStrokes = (control: HTMLElement, engine: BoardEngine) => {
  const listeners = new AbortController();
  const { signal } = listeners;
  let penLiftedAt = -PALM_MS;
  let restoring: ReturnType<typeof setTimeout> | undefined;

  const follow = () => {
    const bounds = engine.strokeBounds();
    control.toggleAttribute("data-yielding", bounds !== null);
    if (bounds === null) {
      restoring ??= setTimeout(() => control.removeAttribute("data-dimmed"), RESTORE_MS);
      return;
    }
    clearTimeout(restoring);
    restoring = undefined;
    if (isNear(control.getBoundingClientRect(), bounds)) control.toggleAttribute("data-dimmed", true);
  };
  const onLift = ({ pointerType, timeStamp }: PointerEvent) => {
    if (pointerType === "pen" && engine.read().strokeActive) penLiftedAt = timeStamp;
  };
  const onTouch = (event: TouchEvent) => {
    if (engine.read().strokeActive || event.timeStamp - penLiftedAt < PALM_MS) event.preventDefault();
  };

  const unsubscribe = engine.subscribe(follow);
  for (const type of ["pointerup", "pointercancel"] as const) {
    document.addEventListener(type, onLift, { capture: true, signal });
  }
  for (const type of ["touchstart", "touchend"] as const) {
    control.addEventListener(type, onTouch, { passive: false, signal });
  }
  return () => {
    unsubscribe();
    listeners.abort();
    clearTimeout(restoring);
  };
};

export function useFloating(engine: BoardEngine): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current !== null) return yieldToStrokes(ref.current, engine);
  }, [engine]);
  return ref;
}
