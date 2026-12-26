import type { Shape } from "@/lib/inputs/contract";
import { type TurnClock, now } from "@/lib/inputs/timeline";
import type { BoardStore } from "./boardStore";
import { moveShapes, scaleShapes } from "./geometry";
import { addShapes, eraseShapes, updateShapes } from "./scene";
import { newId } from "./strokes";
import { selectedShapes } from "./tools/select";
import type { Style } from "./tools/tool";

const COPY_OFFSET = 16;

const copiesOf = (shapes: Shape[], t: number): Shape[] =>
  moveShapes(shapes, COPY_OFFSET, COPY_OFFSET).map((shape) => ({ ...shape, id: newId(), carried: false, t0: t, t1: t }));

export const createSelectionCommands = ({ read, change, log }: BoardStore, clock: TurnClock) => {
  let clipboard: Shape[] = [];

  const update = (shapes: Shape[]) => log(updateShapes(read().events, shapes, now(clock)));
  const insert = (shapes: Shape[]): Shape[] => {
    if (shapes.length === 0) return [];
    const t = now(clock);
    const copies = copiesOf(shapes, t);
    log(addShapes(read().events, copies, t));
    change({ tool: "select", selection: copies.map(({ id }) => id) });
    return copies;
  };

  return {
    select: (selection: string[]) => change({ selection, placing: false }),
    selectAll: () => change({ tool: "select", selection: read().shapes.map(({ id }) => id) }),
    setPlacing: (placing: boolean) => change({ placing }),
    remove: () => log(eraseShapes(read().events, selectedShapes(read()).map(({ id }) => id), now(clock))),
    duplicate: () => {
      insert(selectedShapes(read()));
    },
    copy: () => {
      const selected = selectedShapes(read());
      if (selected.length > 0) clipboard = selected;
    },
    paste: () => {
      clipboard = insert(clipboard);
    },
    enlarge: (factor: number) => update(scaleShapes(selectedShapes(read()), factor)),
    restyle: ({ color, width }: Partial<Style>) =>
      update(
        selectedShapes(read())
          .filter((shape) => (color ?? shape.color) !== shape.color || (width ?? shape.width) !== shape.width)
          .map((shape) => ({ ...shape, color: color ?? shape.color, width: width ?? shape.width })),
      ),
    nudge: (dx: number, dy: number) => {
      const [x, y] = read().nudge;
      if (selectedShapes(read()).length > 0) change({ nudge: [x + dx, y + dy] });
    },
    finishNudge: () => {
      const [dx, dy] = read().nudge;
      if (dx === 0 && dy === 0) return;
      change({ nudge: [0, 0] });
      update(moveShapes(selectedShapes(read()), dx, dy));
    },
  };
};
