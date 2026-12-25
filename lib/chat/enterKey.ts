// Whether a key press in a message box sends it. No imports, so node tests can load it.

export function sendsOnEnter(
  event: { key: string; shiftKey: boolean; altKey: boolean; isComposing: boolean; keyCode: number },
  touchKeyboard: boolean,
): boolean {
  if (event.key !== "Enter" || event.shiftKey || event.altKey || touchKeyboard) return false;
  // 229: Safari ends the input method's composition before the keydown, so `isComposing` is already false.
  return !event.isComposing && event.keyCode !== 229;
}
