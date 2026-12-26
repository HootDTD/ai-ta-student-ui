import type { ConfirmedReading, Reading } from "@/lib/inputs/contract";
import { ReadingLine } from "./ReadingLine";
import { useCorrection } from "./useCorrection";

export type ReadingActions = {
  /** Another turn is in flight. */
  busy: boolean;
  /** Before a line opens for editing, so that an arriving answer does not scroll it away. */
  onCorrecting: () => void;
  onUse: (confirmed: ConfirmedReading) => void;
  onEditAndResend: () => void;
};

export function ReadingCorrection({ reading, busy, onCorrecting, onUse, onEditAndResend }: ReadingActions & { reading: Reading }) {
  const correction = useCorrection(reading, busy, onUse);
  const hasLines = correction.lines.length > 0;
  return (
    <>
      {hasLines && (
        <div>
          <p className="t-small">Select a line to correct it</p>
          <ul className="reading__lines">
            {correction.lines.map(({ text, unsure, hasMath, editing }, index) => (
              <li key={index}>
                <ReadingLine
                  text={text}
                  unsure={unsure}
                  hasMath={hasMath}
                  editing={editing}
                  onOpen={() => { onCorrecting(); correction.open(index); }}
                  onChange={(next) => correction.change(index, next)}
                  onSubmit={correction.use}
                  onCancel={correction.cancel}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="turn__actions">
        {hasLines && <button type="button" className="link link--ui link--strong" aria-disabled={!correction.canUse} onClick={correction.use}>Use this</button>}
        <button type="button" className="link link--ui" onClick={onEditAndResend}>Edit and resend</button>
      </div>
    </>
  );
}
