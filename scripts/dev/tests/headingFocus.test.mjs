import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = new EventTarget();
const { focusHeading } = await import("../../../lib/focusHeading.ts");

test("a heading focused by code shows no box unless the last input was a key", () => {
  const calls = [];
  let quiet;
  const node = { toggleAttribute: (name, on) => { assert.equal(name, "data-quiet-focus"); quiet = on; }, focus: (options) => calls.push({ quiet, ...options }) };
  const after = (type) => {
    if (type) window.dispatchEvent(new Event(type));
    focusHeading(node);
    return calls.at(-1);
  };
  assert.deepEqual(after(null), { quiet: true, preventScroll: true });          // the page just loaded
  assert.deepEqual(after("keydown"), { quiet: false, preventScroll: true });
  assert.deepEqual(after("pointerdown"), { quiet: true, preventScroll: true });
});
