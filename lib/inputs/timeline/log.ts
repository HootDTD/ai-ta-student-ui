import type { BoardEvent, Shape } from "@/lib/inputs/contract";

type Removal = Pick<Extract<BoardEvent, { op: "remove" }>, "t" | "cause">;
type LoggedShape = { shape: Shape; addedAt: number; removal: Removal | null };

export const append = (events: BoardEvent[], event: BoardEvent): BoardEvent[] => [...events, event];

export const foldLog = (events: BoardEvent[]): LoggedShape[] => {
  const shapes = new Map<string, LoggedShape>();
  const change = (id: string, fields: Partial<LoggedShape>) => {
    const logged = shapes.get(id);
    if (logged === undefined) throw new Error(`Board log changes shape ${id} before adding it`);
    shapes.set(id, { ...logged, ...fields });
  };

  for (const event of events) {
    switch (event.op) {
      case "add":
        shapes.set(event.shape.id, { shape: event.shape, addedAt: event.t, removal: null });
        break;
      case "update":
        change(event.id, { shape: event.shape });
        break;
      case "remove":
        event.ids.forEach((id) => change(id, { removal: { t: event.t, cause: event.cause } }));
        break;
      case "restore":
        event.ids.forEach((id) => change(id, { removal: null }));
        break;
    }
  }
  return [...shapes.values()];
};

export const visibleShapes = (events: BoardEvent[]): Shape[] =>
  foldLog(events)
    .filter(({ removal }) => removal === null)
    .map(({ shape }) => shape);
