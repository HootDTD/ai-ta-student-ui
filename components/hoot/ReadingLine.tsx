import { type KeyboardEvent, useRef } from "react";
import { flushSync } from "react-dom";
import MathMarkdown from "@/components/MathMarkdown";
import { ReadingText } from "./ReadingText";

type ReadingLineProps = {
  text: string;
  unsure: boolean;
  hasMath: boolean;
  editing: boolean;
  onOpen: () => void;
  onChange: (text: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
};

const focusEnd = (field: HTMLTextAreaElement | null) => {
  field?.focus();
  field?.setSelectionRange(field.value.length, field.value.length);
};

/** One line Hoot read. Pressing it turns it into a field in the same place; Enter sends the correction. */
export function ReadingLine({ text, unsure, hasMath, editing, onOpen, onChange, onSubmit, onCancel }: ReadingLineProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isEmpty = text.trim() === "";
  const removed = <span className="reading-line__removed">Removed</span>;
  const closeWith = (close: () => void) => {
    flushSync(close);
    buttonRef.current?.focus({ preventScroll: true });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      closeWith(onSubmit);
    }
    if (event.key === "Escape") closeWith(onCancel);
  };

  if (editing) {
    return (
      <>
        <div className="reading-line__grow" data-text={text}>
          <textarea ref={focusEnd} aria-label="Correct this line" enterKeyHint="send" rows={1} value={text} onKeyDown={onKeyDown}
            onChange={({ target }) => onChange(target.value.replaceAll("\n", " "))} />
        </div>
        {hasMath && <div className="reading-line__preview">{isEmpty ? removed : <ReadingText>{text}</ReadingText>}</div>}
      </>
    );
  }
  return (
    <div className="reading-line" onClick={onOpen}>
      <div className="reading-line__scroller">
        <div className="reading-line__text">
          {isEmpty ? removed : <MathMarkdown kind="plain">{text}</MathMarkdown>}
          <button ref={buttonRef} type="button" aria-label={isEmpty ? "Correct the removed line" : `Correct ${text.replaceAll("$", "")}`} />
        </div>
      </div>
      {unsure && <span className="t-small">Hard to read</span>}
    </div>
  );
}
