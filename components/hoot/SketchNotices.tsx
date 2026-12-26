import { AnimatePresence } from "framer-motion";
import { useEffect, useRef } from "react";
import { Notice } from "@/components/ui/Notice";
import { useLatest } from "@/lib/inputs/dom/useLatest";
import type { SketchControls } from "./useSketch";

const UNDO_MS = 6_000;

function RemovedNotice({ onUndo, onExpire }: { onUndo: () => void; onExpire: (hadFocus: boolean) => void }) {
  const undoRef = useRef<HTMLButtonElement>(null);
  const latestExpire = useLatest(onExpire);
  useEffect(() => {
    const timer = setTimeout(() => latestExpire.current(undoRef.current === document.activeElement), UNDO_MS);
    return () => clearTimeout(timer);
  }, [latestExpire]);
  return (
    <Notice role="status">
      <p>Sketch removed. <button ref={undoRef} type="button" className="link link--ui link--strong" onClick={onUndo}>Undo</button></p>
    </Notice>
  );
}

function RetryNotice({ children, label = "Try again", onRetry }: { children: string; label?: string; onRetry: () => void }) {
  return (
    <Notice tone="danger" role="alert">
      <p>{children} <button type="button" className="link link--ui link--strong" onClick={onRetry}>{label}</button></p>
    </Notice>
  );
}

export function SketchNotices({ sketch, onSendAgain }: { sketch: SketchControls; onSendAgain: () => void }) {
  const { loadFailed, openBoard, picture, canUndoRemoval, undoRemoval, forgetRemoved, tooLargeToStore, returned } = sketch;
  return (
    <AnimatePresence initial={false}>
      {returned?.canResend && <RetryNotice key="returned" label="Send again" onRetry={onSendAgain}>{returned.text}</RetryNotice>}
      {returned?.canResend === false && <Notice key="refused" tone="danger" role="alert">{returned.text}</Notice>}
      {loadFailed && <RetryNotice key="load" onRetry={() => void openBoard()}>The whiteboard couldn&apos;t load. Check your connection, then try again.</RetryNotice>}
      {picture.failed && !loadFailed && <RetryNotice key="picture" onRetry={() => void picture.redraw()}>Your sketch is kept but couldn&apos;t be shown. Check your connection, then try again.</RetryNotice>}
      {canUndoRemoval && <RemovedNotice key="removed" onUndo={undoRemoval} onExpire={forgetRemoved} />}
      {tooLargeToStore && <Notice key="large" role="status">This sketch is too large to survive a reload. Send it before leaving the page.</Notice>}
    </AnimatePresence>
  );
}
