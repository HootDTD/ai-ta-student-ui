import type { BoardEvent } from "./board";

export type Render = { blob: Blob; width: number; height: number };

export type Sketch = { events: BoardEvent[]; model: Render; display: Render; thumbnail: Render };
