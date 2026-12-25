import test from "node:test";
import assert from "node:assert/strict";
import { sendsOnEnter } from "../../../lib/chat/enterKey.ts";

const enter = (extra = {}) => ({ key: "Enter", shiftKey: false, altKey: false, isComposing: false, keyCode: 13, ...extra });

test("Enter sends from a mouse-and-keyboard device", () => {
  assert.equal(sendsOnEnter(enter(), false), true);
});

test("Shift or Alt with Enter, and other keys, do not send", () => {
  for (const event of [enter({ shiftKey: true }), enter({ altKey: true }), enter({ key: "a", keyCode: 65 })]) {
    assert.equal(sendsOnEnter(event, false), false);
  }
});

test("an input method's composition Enter never sends", () => {
  assert.equal(sendsOnEnter(enter({ isComposing: true }), false), false);
  // Safari ends the composition before the keydown and reports 229 instead.
  assert.equal(sendsOnEnter(enter({ keyCode: 229 }), false), false);
});

test("on a touch keyboard Enter is a new line", () => {
  assert.equal(sendsOnEnter(enter(), true), false);
});
