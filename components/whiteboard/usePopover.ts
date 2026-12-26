import { type RefObject, useLayoutEffect, useRef } from "react";
import { moveFocus } from "@/lib/inputs/dom/moveFocus";
import { type Alignment, placePopover } from "@/lib/inputs/dom/popoverPlacement";
import { swallowPress } from "@/lib/inputs/dom/swallowPress";
import { useLatest } from "@/lib/inputs/dom/useLatest";

export function usePopover(
  isPresent: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  align: Alignment,
  onClose: () => void,
): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  const latestClose = useLatest(onClose);
  useLayoutEffect(() => {
    const panel = ref.current;
    const anchor = anchorRef.current;
    if (!panel || !anchor || !isPresent) return;
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    const place = () => {
      const size = { width: panel.offsetWidth, height: panel.offsetHeight };
      const viewport = { width: document.documentElement.clientWidth, height: window.innerHeight };
      const { left, top } = placePopover(anchor.getBoundingClientRect(), size, viewport, align);
      Object.assign(panel.style, { left: `${left}px`, top: `${top}px` });
    };
    panel.togglePopover(true);
    place();
    window.addEventListener("resize", place, options);
    document.addEventListener("pointerdown", (event) => {
      const { target } = event;
      if (!(target instanceof Node) || panel.contains(target) || anchor.contains(target)) return;
      swallowPress(event);
      latestClose.current();
    }, options);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") latestClose.current();
      else if (!moveFocus(panel, event)) return;
      event.preventDefault();
      event.stopPropagation();
    }, options);
    return () => {
      listeners.abort();
      if (panel.contains(document.activeElement)) anchor.focus();
    };
  }, [isPresent, anchorRef, align, latestClose]);
  return ref;
}
