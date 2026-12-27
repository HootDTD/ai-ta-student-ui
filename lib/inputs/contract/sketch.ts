import type { BoardEvent } from "./board";

export type Render = { blob: Blob; width: number; height: number };

/** `side` is the theme `display` and `thumbnail` are painted for. */
export type Sketch = { events: BoardEvent[]; side: "light" | "dark"; model: Render; display: Render; thumbnail: Render };
