import type { ReactNode } from "react";

type BoardTopBarProps = {
  attached: boolean;
  isEmpty: boolean;
  /** Undo and Redo, where the tool strip has no room for them. */
  history: ReactNode;
  more: ReactNode;
  onCancel: () => void;
  onDone: () => void;
};

export function BoardTopBar({ attached, isEmpty, history, more, onCancel, onDone }: BoardTopBarProps) {
  return (
    <div className="board-bar">
      <div className="board-bar__start">
        <button type="button" className="board-bar__cancel" onClick={onCancel}><span className="link link--chrome">Cancel</span></button>
      </div>
      {history}
      <div className="board-bar__end">
        {more}
        <button type="button" className="btn" aria-disabled={isEmpty} onClick={onDone}>{attached ? "Update" : "Done"}</button>
      </div>
    </div>
  );
}
