import { PenLine } from "lucide-react";
import type { SketchControls } from "./useSketch";

export function SketchButton({ buttonRef, loading, open }: Pick<SketchControls, "buttonRef" | "loading" | "open">) {
  return (
    <button ref={buttonRef} type="button" className="composer__toggle" aria-label="Sketch: open whiteboard" aria-busy={loading || undefined}
      onClick={({ currentTarget }) => void open(currentTarget)}>
      <PenLine size={16} aria-hidden="true" /><span className="composer__toggle-label">Sketch</span>
    </button>
  );
}
