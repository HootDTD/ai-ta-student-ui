import { limits } from "@/lib/inputs/contract";
import type { BoardEvent, Render, Shape, Sketch, SketchImage } from "@/lib/inputs/contract";
import { type Box, renderCrop, visibleShapes } from "@/lib/inputs/timeline";
import type { BoardSide, PaletteSide } from "./palette";
import { type Frame, drawBoard } from "./render";

const MAX_SCALE = 2;
const SHRINK = 0.75;
const REDUCED_EDGE_PX = 768;
const PNG = "image/png";
const THUMBNAIL = { width: 94, height: 50, padding: 4, thinnestStroke: 1.5 };

const frameCrop = ([x0, y0, x1, y1]: Box, side: PaletteSide, longEdge: number, shrink = 1): Frame => {
  const [w, h] = [x1 - x0, y1 - y0];
  const scale = Math.min(MAX_SCALE, longEdge / Math.max(w, h)) * shrink;
  const pixels = (length: number) => Math.max(1, Math.round(length * scale));
  return { side, view: { origin: [x0, y0], scale }, width: pixels(w), height: pixels(h) };
};

const toBlob = (dataUrl: string): Blob => {
  const [, base64] = dataUrl.split(`data:${PNG};base64,`);
  if (base64 === undefined) throw new Error("The browser could not encode the sketch");
  return new Blob([Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))], { type: PNG });
};

const drawPng = (shapes: Shape[], frame: Frame, thinnest: number): SketchImage => {
  const { width, height } = frame;
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("The browser refused a canvas for the sketch");
  drawBoard(context, shapes, frame, thinnest);
  return { data_url: canvas.toDataURL(PNG), width, height };
};

const encodePng = (shapes: Shape[], frame: Frame, thinnest = 0): Render => {
  const { data_url: dataUrl, width, height } = drawPng(shapes, frame, thinnest);
  return { blob: toBlob(dataUrl), width, height };
};

const encodeModel = (shapes: Shape[], crop: Box): Render => {
  let shrink = 1;
  const encode = () => encodePng(shapes, frameCrop(crop, "model", limits.modelRenderEdgePx, shrink));
  let render = encode();
  while (render.blob.size > limits.modelRenderBytes) {
    shrink *= SHRINK;
    render = encode();
  }
  return render;
};

const encodeThumbnail = (shapes: Shape[], [x0, y0, x1, y1]: Box, side: BoardSide): Render => {
  const { width, height, padding, thinnestStroke } = THUMBNAIL;
  const ratio = window.devicePixelRatio;
  const scale = Math.min((width - 2 * padding) / (x1 - x0), (height - 2 * padding) / (y1 - y0));
  const origin = [(x0 + x1 - width / scale) / 2, (y0 + y1 - height / scale) / 2] as const;
  const frame: Frame = {
    side,
    view: { origin, scale: scale * ratio },
    width: Math.round(width * ratio),
    height: Math.round(height * ratio),
  };
  return encodePng(shapes, frame, thinnestStroke / scale);
};

export const renderSketch = (events: BoardEvent[], side: BoardSide): Sketch | null => {
  const shapes = visibleShapes(events);
  const crop = renderCrop(shapes);
  if (crop === null) return null;
  return {
    events,
    side,
    model: encodeModel(shapes, crop),
    display: encodePng(shapes, frameCrop(crop, side, limits.modelRenderEdgePx)),
    thumbnail: encodeThumbnail(shapes, crop, side),
  };
};

export const renderReduced = (events: BoardEvent[]): SketchImage | null => {
  const shapes = visibleShapes(events);
  const crop = renderCrop(shapes);
  return crop === null ? null : drawPng(shapes, frameCrop(crop, "model", REDUCED_EDGE_PX), 0);
};
