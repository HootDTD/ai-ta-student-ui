import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { Shape } from "@/lib/inputs/contract";
import { DUR } from "@/lib/motion";
import { drawnBounds } from "@/lib/whiteboard/geometry";
import { toScreen } from "@/lib/whiteboard/tools/hand";
import type { View } from "@/lib/whiteboard/tools/tool";

/** A dashed frame around one shape, outside its ink: what Hoot is talking about. */
export function BoardOutline({ shape, view }: { shape: Shape | undefined; view: View }) {
  const fade = useReducedMotion() ? {} : { exit: { opacity: 0, transition: { duration: DUR.swap } } };
  const place = (outlined: Shape) => {
    const [x0, y0, x1, y1] = drawnBounds(outlined);
    const [left, top] = toScreen(view, [x0, y0]);
    const [right, bottom] = toScreen(view, [x1, y1]);
    return { left, top, width: right - left, height: bottom - top };
  };
  return (
    <AnimatePresence>
      {shape && <motion.div key={shape.id} data-outlined={shape.id} {...fade} style={place(shape)} className="board-outline" />}
    </AnimatePresence>
  );
}
