import type { ReactNode } from "react";
import { BoardDialog } from "./BoardDialog";

type Choice = { label: string; onPress: () => void };

type BoardConsentProps = {
  title: string;
  accept: Choice;
  /** Also Escape, Back and a press outside. */
  decline: Choice;
  children: ReactNode;
};

/** What an input does with the student's work, shown before its first use. Mount it inside `AnimatePresence`. */
export function BoardConsent({ title, accept, decline, children }: BoardConsentProps) {
  return (
    <BoardDialog label={title} layout="card" onDismiss={decline.onPress} onScrimPress={decline.onPress}>
      <div className="board-consent" onKeyDown={({ key }) => { if (key === "Escape") decline.onPress(); }}>
        <h2 className="t-h2">{title}</h2>
        <p className="t-ui">{children}</p>
        <div className="board-consent__actions">
          <button type="button" className="btn" onClick={accept.onPress}>{accept.label}</button>
          <button type="button" className="btn board-consent__decline" onClick={decline.onPress}>{decline.label}</button>
        </div>
      </div>
    </BoardDialog>
  );
}
