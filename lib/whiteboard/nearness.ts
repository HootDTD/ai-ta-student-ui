import type { Box } from "@/lib/inputs/timeline";

const NEAR_PX = 32;

type Edges = Pick<DOMRect, "left" | "top" | "right" | "bottom">;

export const isNear = ({ left, top, right, bottom }: Edges, [x0, y0, x1, y1]: Box): boolean =>
  x0 <= right + NEAR_PX && x1 >= left - NEAR_PX && y0 <= bottom + NEAR_PX && y1 >= top - NEAR_PX;
