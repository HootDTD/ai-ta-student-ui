import type { ReactNode } from "react";
import type { BoardEngine } from "@/lib/whiteboard/board";
import { useFloating } from "./useFloating";

type BoardFloatingProps = { engine: BoardEngine; className?: string; children: ReactNode };

/** A control over the paper that yields to a stroke near it. */
export function BoardFloating({ engine, className = "", children }: BoardFloatingProps) {
  return <div ref={useFloating(engine)} className={`board-floating ${className}`}>{children}</div>;
}
