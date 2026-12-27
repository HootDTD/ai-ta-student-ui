export const isApple = /Mac|iPhone|iPad/.test(navigator.platform);
export const MOD = isApple ? "⌘" : "Ctrl";
export const REDO = isApple ? "⇧ ⌘ Z" : "Shift Ctrl Z";
