import { type RefObject, useLayoutEffect } from "react";

export function useReturnFocus(panelRef: RefObject<HTMLElement | null>, focusHome: () => void): void {
  useLayoutEffect(() => {
    const panel = panelRef.current;
    return () => {
      if (panel?.contains(document.activeElement)) focusHome();
    };
  }, [panelRef, focusHome]);
}
