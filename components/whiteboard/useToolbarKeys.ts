import { type RefObject, useEffect, useRef } from "react";

const targetOf = (key: string, index: number, count: number): number | null => {
  switch (key) {
    case "ArrowRight":
      return (index + 1) % count;
    case "ArrowLeft":
      return (index - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
};

export function useToolbarKeys(): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const toolbar = ref.current;
    if (toolbar === null) return;
    const moveFocus = (event: KeyboardEvent) => {
      const items = [...toolbar.querySelectorAll<HTMLElement>("button[tabindex]")];
      const index = items.findIndex((item) => item === event.target);
      const target = index === -1 ? null : targetOf(event.key, index, items.length);
      if (target === null) return;
      event.preventDefault();
      event.stopPropagation();
      items[target]?.focus();
    };
    toolbar.addEventListener("keydown", moveFocus);
    return () => toolbar.removeEventListener("keydown", moveFocus);
  }, []);
  return ref;
}
