const holdUntilAborted = (signal: AbortSignal) => {
  const acquire = async () => {
    if (document.visibilityState === "hidden") return;
    try {
      const lock = await navigator.wakeLock.request("screen");
      if (signal.aborted) await lock.release();
      else signal.addEventListener("abort", () => void lock.release());
    } catch (error) {
      if (!(error instanceof DOMException)) throw error;
    }
  };
  document.addEventListener("visibilitychange", () => void acquire(), { signal });
  void acquire();
};

export const createWakeLock = () => {
  let held: AbortController | null = null;
  return {
    setHeld: (next: boolean) => {
      if (next === (held !== null) || !("wakeLock" in navigator)) return;
      held?.abort();
      held = next ? new AbortController() : null;
      if (held !== null) holdUntilAborted(held.signal);
    },
  };
};
