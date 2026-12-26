let releasedDepth: number | null = null;

function currentDepth(): number {
  const state: unknown = window.history.state;
  if (typeof state !== "object" || state === null || !("sheetDepth" in state)) return 0;
  return typeof state.sheetDepth === "number" ? state.sheetDepth : 0;
}

function claimEntry(): number {
  const depth = currentDepth();
  if (depth > 0 && releasedDepth === depth) {
    releasedDepth = null;
    return depth;
  }
  window.history.scrollRestoration = "manual";
  window.history.pushState({ sheetDepth: depth + 1 }, "");
  return depth + 1;
}

// A sheet that opens within the microtask takes the entry over: React strict mode remounts effects at once.
function releaseEntry(depth: number): void {
  releasedDepth = depth;
  queueMicrotask(() => {
    if (releasedDepth !== depth) return;
    releasedDepth = null;
    if (currentDepth() === depth) window.history.back();
  });
}

/** One history entry per open sheet, numbered by depth, so Back closes only the top one. */
export function holdSheetEntry(onBack: () => void): () => void {
  const depth = claimEntry();
  const onPopState = () => {
    if (currentDepth() < depth) onBack();
  };
  window.addEventListener("popstate", onPopState);
  return () => {
    window.removeEventListener("popstate", onPopState);
    releaseEntry(depth);
  };
}
