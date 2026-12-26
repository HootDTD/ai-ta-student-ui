import { describe, expect, it } from "vitest";
import { microphoneFailure } from "./capture";

describe("microphoneFailure", () => {
  it.each([
    ["NotAllowedError", "blocked"],
    ["NotFoundError", "no_microphone"],
    ["NotReadableError", "in_use"],
    ["AbortError", "in_use"],
    ["SecurityError", "unsupported"],
  ])("maps %s to %s", (name, failure) => {
    expect(microphoneFailure(new DOMException("", name))).toBe(failure);
  });

  it("rethrows an error that is not about the microphone", () => {
    const defect = new TypeError("audio is not iterable");
    expect(() => microphoneFailure(defect)).toThrow(defect);
  });
});
