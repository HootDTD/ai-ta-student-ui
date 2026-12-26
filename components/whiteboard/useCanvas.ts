import { type RefObject, useEffect } from "react";
import type { Shape } from "@/lib/inputs/contract";
import type { Band } from "@/lib/whiteboard/barPlacement";
import type { BoardEngine } from "@/lib/whiteboard/board";
import type { BoardSide } from "@/lib/whiteboard/palette";
import { drawBoard, drawShape } from "@/lib/whiteboard/render";
import { drawSelection } from "@/lib/whiteboard/selectionFrame";
import { type Size, nextZoom } from "@/lib/whiteboard/tools/hand";
import { framedShapes } from "@/lib/whiteboard/tools/select";
import type { Preview } from "@/lib/whiteboard/tools/tool";
import { canvasPoint } from "./usePointerInput";

type Surfaces = {
  rootRef: RefObject<HTMLElement | null>;
  clearRef: RefObject<HTMLElement | null>;
  sceneRef: RefObject<HTMLCanvasElement | null>;
  liveRef: RefObject<HTMLCanvasElement | null>;
};
type Canvas = { element: HTMLCanvasElement; context: CanvasRenderingContext2D };
type PinchEvent = Event & { scale: number; clientX: number; clientY: number };

const MAX_PIXEL_RATIO = 2;
const DIMMED = 0.3;
const NOTHING: Preview = { drawn: [], dimmed: [], view: null };
const WHEEL_LINE_PX = 16;
const MAX_WHEEL_ZOOM = 10;
const ZOOM_KEYS = new Map<string, "in" | "out">([["+", "in"], ["=", "in"], ["-", "out"], ["_", "out"]]);

const openCanvas = (element: HTMLCanvasElement): Canvas => {
  const context = element.getContext("2d");
  if (context === null) throw new Error("The browser refused a canvas for the board");
  return { element, context };
};

const resizeTo = ({ element }: Canvas, width: number, height: number) => {
  if (element.width === width && element.height === height) return;
  element.width = width;
  element.height = height;
};

const bandOf = ({ offsetTop: top, offsetHeight: height }: HTMLElement): Band => ({ top, bottom: top + height });

const sizeOf = ({ clientWidth: width, clientHeight: height }: HTMLElement): Size => ({ width, height });

const createPainter = (scene: Canvas, live: Canvas, engine: BoardEngine, side: BoardSide) => {
  let painted: unknown[] = [];

  return () => {
    const state = engine.read();
    const { shapes, view, paper } = state;
    if (paper === null) return;
    const ratio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio);
    const [width, height] = [Math.round(paper.width * ratio), Math.round(paper.height * ratio)];
    const scale = view.scale * ratio;
    const { drawn, dimmed } = engine.preview() ?? NOTHING;
    const isDimmed = ({ id }: Shape) => dimmed.includes(id);
    const still = shapes.filter((shape) => !isDimmed(shape) && !drawn.some(({ id }) => id === shape.id));
    const faded = shapes.filter(isDimmed);

    const content = [width, height, view, ...still, "faded", ...faded];
    if (content.length !== painted.length || content.some((item, index) => item !== painted[index])) {
      painted = content;
      resizeTo(scene, width, height);
      drawBoard(scene.context, still, { side, view: { origin: view.origin, scale }, width, height });
      scene.context.globalAlpha = DIMMED;
      faded.forEach((shape) => drawShape(scene.context, shape, side));
      scene.context.globalAlpha = 1;
    }

    resizeTo(live, width, height);
    live.context.setTransform(1, 0, 0, 1, 0, 0);
    live.context.clearRect(0, 0, width, height);
    live.context.setTransform(scale, 0, 0, scale, -view.origin[0] * scale, -view.origin[1] * scale);
    drawn.forEach((shape) => drawShape(live.context, shape, side));
    live.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (state.editing === null) drawSelection(live.context, framedShapes(state, drawn), view, side);
  };
};

const keepPainted = (root: HTMLElement, clear: HTMLElement, scene: Canvas, live: Canvas, engine: BoardEngine, side: BoardSide) => {
  const paint = createPainter(scene, live, engine, side);
  let frame: number | null = null;
  const unsubscribe = engine.subscribe(() => {
    frame ??= requestAnimationFrame(() => {
      frame = null;
      paint();
      engine.forgetPredicted();
    });
  });
  let board = sizeOf(root);
  const observer = new ResizeObserver(() => {
    const { width, height } = board;
    board = sizeOf(root);
    const isSameBoard = board.width === width && board.height === height;
    engine.resize({ ...sizeOf(live.element), clear: bandOf(clear) }, isSameBoard ? "corner" : "center");
    paint();
  });
  observer.observe(live.element);
  observer.observe(clear);
  return () => {
    observer.disconnect();
    unsubscribe();
    if (frame !== null) cancelAnimationFrame(frame);
  };
};

const isPinchEvent = (event: Event): event is PinchEvent => "scale" in event && "clientX" in event && "clientY" in event;

const wheelZoom = (deltaY: number) =>
  Math.exp(-Math.max(-MAX_WHEEL_ZOOM, Math.min(MAX_WHEEL_ZOOM, deltaY)) / 100);

const listenForZoomAndPan = (root: HTMLElement, canvas: HTMLCanvasElement, engine: BoardEngine) => {
  const listeners = new AbortController();
  const options = { passive: false, signal: listeners.signal };
  let touches = 0;
  let pinchScale = 1;

  const zoomAt = ({ clientX, clientY }: { clientX: number; clientY: number }, factor: number) => {
    const at = canvasPoint(canvas, [clientX, clientY]);
    engine.look(at, at, factor);
  };
  const onTouch = (event: TouchEvent) => {
    event.preventDefault();
    touches = event.targetTouches.length;
  };
  const onPinch = (event: Event) => {
    event.preventDefault();
    if (!isPinchEvent(event) || touches > 0) return;
    if (event.type === "gesturechange") zoomAt(event, event.scale / pinchScale);
    pinchScale = event.scale;
  };
  const onWheel = (event: WheelEvent) => {
    const zooms = event.ctrlKey || event.metaKey;
    if (!zooms && event.target !== canvas) return;
    event.preventDefault();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE_PX : 1;
    if (zooms) zoomAt(event, wheelZoom(event.deltaY * unit));
    else engine.look([0, 0], [-event.deltaX * unit, -event.deltaY * unit], 1);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const direction = ZOOM_KEYS.get(event.key);
    if (direction === undefined || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    engine.setZoom(nextZoom(engine.read().view.scale, direction));
  };

  for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"] as const) {
    canvas.addEventListener(type, onTouch, options);
  }
  for (const type of ["gesturestart", "gesturechange"]) root.addEventListener(type, onPinch, options);
  root.addEventListener("wheel", onWheel, options);
  document.addEventListener("keydown", onKeyDown, options);
  canvas.addEventListener("contextmenu", (event) => event.preventDefault(), options);
  return () => listeners.abort();
};

export function useCanvas({ rootRef, clearRef, sceneRef, liveRef }: Surfaces, engine: BoardEngine, side: BoardSide): void {
  useEffect(() => {
    const [root, clear, scene, live] = [rootRef.current, clearRef.current, sceneRef.current, liveRef.current];
    if (root === null || clear === null || scene === null || live === null) return;
    const stopPainting = keepPainted(root, clear, openCanvas(scene), openCanvas(live), engine, side);
    const stopListening = listenForZoomAndPan(root, live, engine);
    return () => {
      stopListening();
      stopPainting();
    };
  }, [rootRef, clearRef, sceneRef, liveRef, engine, side]);
}
