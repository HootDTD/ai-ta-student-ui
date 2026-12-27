import { useSyncExternalStore } from "react";

const narrow = () => window.matchMedia("(width < 560px)");

const subscribe = (listener: () => void) => {
  const query = narrow();
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};

export const useNarrow = (): boolean => useSyncExternalStore(subscribe, () => narrow().matches);
