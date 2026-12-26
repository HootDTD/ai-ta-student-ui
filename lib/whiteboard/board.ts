import type { BoardEvent } from "@/lib/inputs/contract";
import { type TurnClock, clockTime, now } from "@/lib/inputs/timeline";
import { type BoardState, createStore } from "./boardStore";
import { type Position, moveShapes } from "./geometry";
import { redo, undo } from "./history";
import { makeRoom, revealView, revealWritten } from "./keepInView";
import { removeRecentTouch } from "./pointerPolicy";
import { clearBoard } from "./scene";
import { createSelectionCommands } from "./selectionCommands";
import { createStrokes } from "./strokes";
import { createTextCommands } from "./textCommands";
import { type Paper, centerOf, fitView, lookFrom, toBoard } from "./tools/hand";
import { selectedShapes } from "./tools/select";
import { PLACING_TOOLS, type Preview, type Style, type ToolId } from "./tools/tool";

const pendingPreview = (state: BoardState): Preview | null => {
  if (state.editing !== null) return { drawn: [{ ...state.editing, text: "" }], dimmed: [], view: null };
  const [dx, dy] = state.nudge;
  return dx === 0 && dy === 0 ? null : { drawn: moveShapes(selectedShapes(state), dx, dy), dimmed: [], view: null };
};

export const createBoard = (clock: TurnClock, initial: BoardEvent[]) => {
  const store = createStore(initial);
  const { read, change, changeSetting, log } = store;
  const selecting = createSelectionCommands(store, clock);
  const writing = createTextCommands(store, clock);
  const strokes = createStrokes(store, writing.edit);

  const look = (from: Position, to: Position, factor: number) =>
    change({ view: lookFrom(read().view, from, to, factor) });
  const setTool = (tool: ToolId) =>
    change({ tool, selection: tool === "select" ? read().selection : [], placing: false });
  const setPencilMode = (on: boolean) => changeSetting("pencilMode", on);
  const setKeepTool = (on: boolean) => changeSetting("keepTool", on);

  return {
    ...selecting,
    ...writing,
    ...strokes,
    read,
    subscribe: store.subscribe,
    timeOf: (pageTime: number) => clockTime(clock, pageTime),
    preview: () => strokes.preview() ?? pendingPreview(read()),
    settle: () => {
      strokes.finish(now(clock));
      selecting.finishNudge();
      writing.finishText();
    },
    look,
    resize: (paper: Paper, held: "center" | "corner") => {
      const { paper: previous, shapes, view } = read();
      if (previous === null) return change({ paper, view: fitView(shapes, paper) });
      const centered = () => lookFrom(view, centerOf(previous), centerOf(paper), 1);
      change({ paper, view: held === "center" ? centered() : makeRoom(view, shapes, previous, paper) });
    },
    reveal: (id: string) => {
      const { paper, shapes, view } = read();
      const shape = shapes.find((candidate) => candidate.id === id);
      if (paper !== null && shape !== undefined) change({ view: revealView(view, shape, paper) });
    },
    revealWritten: (id: string) => {
      const { paper, shapes, view } = read();
      const written = shapes.find((candidate) => candidate.id === id);
      if (paper !== null && written !== undefined) change({ view: revealWritten(view, written, paper) });
    },
    enterPencilMode: (t: number) => {
      setPencilMode(true);
      log(removeRecentTouch(read().events, t));
    },
    setPencilMode,
    setTool,
    placeAtCenter: () => {
      const { paper, view } = read();
      if (paper === null) return;
      const client = centerOf(paper);
      strokes.begin("mouse", false, { at: toBoard(view, client), client, pressure: 0, t: now(clock), shift: false });
      strokes.finish(now(clock));
    },
    stepBack: () => {
      const { tool, keepTool } = read();
      if (selectedShapes(read()).length > 0) selecting.select([]);
      else if (keepTool && PLACING_TOOLS.includes(tool)) setKeepTool(false);
      else setTool("select");
    },
    setStyle: (style: Partial<Style>) => {
      change({ style: { ...read().style, ...style } });
      selecting.restyle(style);
    },
    setCharacterKeys: (on: boolean) => changeSetting("characterKeys", on),
    setShortcutsOpen: (shortcutsOpen: boolean) => change({ shortcutsOpen }),
    setKeepTool,
    setZoom: (zoom: number) => {
      const { paper, view } = read();
      if (paper !== null) look(centerOf(paper), centerOf(paper), zoom / view.scale);
    },
    fit: () => {
      const { paper, shapes } = read();
      if (paper !== null) change({ view: fitView(shapes, paper) });
    },
    undo: () => log(undo(read().events, now(clock))),
    redo: () => log(redo(read().events, now(clock))),
    clear: () => log(clearBoard(read().events, now(clock))),
  };
};

export type BoardEngine = ReturnType<typeof createBoard>;
