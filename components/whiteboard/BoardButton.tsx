import type { ComponentProps } from "react";

type BoardButtonProps = Omit<ComponentProps<"button">, "type" | "className" | "aria-label" | "disabled"> & { label: string };

/** An icon control. Its face is smaller than the target around it. It is never `disabled`, because a button that
 *  loses its use while it has focus would drop the focus; `aria-disabled` says the same. */
export function BoardButton({ label, title = label, children, ...button }: BoardButtonProps) {
  return (
    <button type="button" title={title} {...button} aria-label={label} className="board-btn">
      <span className="board-btn__face">{children}</span>
    </button>
  );
}
