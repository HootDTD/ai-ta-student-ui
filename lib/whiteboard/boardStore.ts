import type { BoardEvent } from "@/lib/inputs/contract";
import { visibleShapes } from "@/lib/inputs/timeline";
import type { Position } from "./geometry";
import type { PencilMode } from "./pointerPolicy";
import type { Paper } from "./tools/hand";
import type { TextShape, ToolBoard, ToolId } from "./tools/tool";

export type BoardState = ToolBoard & {
  events: BoardEvent[];
  tool: ToolId;
  keepTool: boolean;
  pencilMode: PencilMode;
  paper: Paper | null;
  strokeActive: boolean;
  editing: TextShape | null;
  placing: boolean;
  nudge: Position;
  characterKeys: boolean;
  shortcutsOpen: boolean;
};

export type BoardStore = {
  read: () => BoardState;
  change: (fields: Partial<BoardState>) => void;
  changeSetting: (setting: Setting, on: boolean) => void;
  log: (events: BoardEvent[]) => void;
  notify: () => void;
  subscribe: (listener: () => void) => () => void;
};

const SETTING_KEYS = {
  pencilMode: "hoot_pencil",
  keepTool: "hoot_keep_tool",
  characterKeys: "hoot_character_keys",
};
type Setting = keyof typeof SETTING_KEYS;

const readSetting = (setting: Setting): boolean | null => {
  const stored = localStorage.getItem(SETTING_KEYS[setting]);
  return stored === null ? null : stored === "on";
};

export const createStore = (initial: BoardEvent[]): BoardStore => {
  let state: BoardState = {
    events: initial,
    shapes: visibleShapes(initial),
    selection: [],
    tapped: null,
    tool: "pen",
    style: { color: "ink", width: "medium" },
    keepTool: readSetting("keepTool") ?? false,
    pencilMode: readSetting("pencilMode"),
    view: { origin: [0, 0], scale: 1 },
    paper: null,
    strokeActive: false,
    editing: null,
    placing: false,
    nudge: [0, 0],
    characterKeys: readSetting("characterKeys") ?? true,
    shortcutsOpen: false,
  };
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  const change = (fields: Partial<BoardState>) => {
    state = { ...state, ...fields };
    notify();
  };
  return {
    read: () => state,
    change,
    changeSetting: (setting, on) => {
      localStorage.setItem(SETTING_KEYS[setting], on ? "on" : "off");
      change({ [setting]: on });
    },
    log: (events) => {
      if (events === state.events) return;
      const shapes = visibleShapes(events);
      change({ events, shapes, selection: state.selection.filter((id) => shapes.some((shape) => shape.id === id)) });
    },
    notify,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};
