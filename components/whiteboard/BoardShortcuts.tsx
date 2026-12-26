import { useEffect, useRef } from "react";
import type { BoardEngine } from "@/lib/whiteboard/board";
import { BoardDialog } from "./BoardDialog";
import { BoardSwitch } from "./BoardSwitch";
import { MOD, REDO, isApple } from "./shortcutKeys";

const SECTIONS = [
  {
    title: "Tools",
    rows: [
      ["Select", "V"],
      ["Pen", "P or D"],
      ["Eraser", "E"],
      ["Rectangle", "R"],
      ["Ellipse", "O"],
      ["Arrow", "A"],
      ["Line", "L"],
      ["Text", "T"],
      ["Hand", "H, or hold Space"],
      ["Place a shape or text in the middle", "Enter"],
    ],
  },
  {
    title: "Editing",
    rows: [
      ["Undo", `${MOD} Z`],
      ["Redo", isApple ? REDO : `${REDO} or Ctrl Y`],
      ["Select all", `${MOD} A`],
      ["Copy", `${MOD} C`],
      ["Paste", `${MOD} V`],
      ["Duplicate", `${MOD} D`],
      ["Delete", "Backspace or Delete"],
      ["Move by 1 px, or 10 px with Shift", "Arrow keys"],
      ["Edit selected text", "Enter"],
      ["Finish text, deselect, back to Select", "Esc"],
    ],
  },
  {
    title: "Board",
    rows: [
      ["Zoom in or out", `${MOD} + or −`],
      ["Zoom to fit", "Shift 1"],
      ["Zoom to 100%", "Shift 0"],
      ["Done", `${MOD} Enter`],
      ["Show these shortcuts", "?"],
    ],
  },
];

type BoardShortcutsProps = { engine: BoardEngine; characterKeys: boolean };

export function BoardShortcuts({ engine, characterKeys }: BoardShortcutsProps) {
  const backRef = useRef<HTMLButtonElement>(null);
  useEffect(() => backRef.current?.focus(), []);
  const close = () => engine.setShortcutsOpen(false);
  return (
    <BoardDialog label="Keyboard shortcuts" layout="card" onDismiss={close}>
      <div className="sheet__head board-keys__head">
        <button ref={backRef} type="button" className="link link--chrome" onClick={close}>← Back</button>
        <span className="t-label">Keyboard shortcuts</span>
      </div>
      <BoardSwitch label="Single-letter shortcuts" checked={characterKeys} onChange={engine.setCharacterKeys} />
      {SECTIONS.map(({ title, rows }) => (
        <section key={title} className="board-keys__section">
          <h3 className="t-label">{title}</h3>
          <dl className="board-keys">
            {rows.map(([action, keys]) => (
              <div key={action} className="board-keys__row"><dt>{action}</dt><dd>{keys}</dd></div>
            ))}
          </dl>
        </section>
      ))}
    </BoardDialog>
  );
}
