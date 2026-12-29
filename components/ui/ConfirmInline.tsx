"use client";
import { useId, useLayoutEffect, useRef } from "react";
import { Notice } from "./Notice";
export interface ConfirmInlineProps {
  question: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}
export function ConfirmInline({ question, confirmLabel, cancelLabel, onConfirm, onCancel, returnFocusRef }: ConfirmInlineProps) {
  const id = useId();
  const safe = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const previous = document.activeElement;
    const restore = () => returnFocusRef?.current ?? previous;
    const cancel = safe.current;
    cancel?.focus();
    return () => queueMicrotask(() => {
      const target = restore();
      // Only when the dialog took focus with it: a second question opening elsewhere keeps it.
      const lost = document.activeElement === document.body || !document.activeElement;
      if (lost && !cancel?.isConnected && target instanceof HTMLElement && target.isConnected) target.focus();
    });
  }, [returnFocusRef]);
  return <div className="confirm" role="alertdialog" aria-labelledby={id} onKeyDown={e => {
    if (e.key === "Escape") { e.stopPropagation(); onCancel(); }
  }}><Notice tone="warning" fold={false}><p id={id}>{question}</p><div className="confirm__actions">
    <button className="btn btn--sm" type="button" onClick={onConfirm}>{confirmLabel}</button>
    <button className="link link--ui" type="button" ref={safe} onClick={onCancel}>{cancelLabel}</button>
  </div></Notice></div>;
}
