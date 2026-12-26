import { type RefObject, useLayoutEffect, useRef } from "react";
import { holdSheetEntry } from "@/lib/inputs/dom/sheetHistory";
import { useLatest } from "@/lib/inputs/dom/useLatest";

const keepOpenOnEscape = (event: KeyboardEvent) => {
  if (event.key === "Escape") event.preventDefault();
};

/** A native modal that Escape never closes. Back, and any close the platform makes, call `onDismiss`. */
export function useModalDialog(isPresent: boolean, onDismiss: () => void): RefObject<HTMLDialogElement | null> {
  const ref = useRef<HTMLDialogElement>(null);
  const latestDismiss = useLatest(onDismiss);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || !isPresent) return;
    const onClose = () => {
      if (!dialog.open) latestDismiss.current();
    };
    dialog.showModal();
    dialog.addEventListener("close", onClose);
    window.addEventListener("keydown", keepOpenOnEscape, { capture: true });
    const releaseEntry = holdSheetEntry(() => latestDismiss.current());
    return () => {
      releaseEntry();
      window.removeEventListener("keydown", keepOpenOnEscape, { capture: true });
      dialog.removeEventListener("close", onClose);
      dialog.close();
    };
  }, [isPresent, latestDismiss]);
  return ref;
}
