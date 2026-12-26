import { expect, it } from "vitest";
import { spokenDuration } from "./spokenDuration";

it.each([
  [[], "0:00"],
  [[{ t0: 1_200, t1: 5_400 }, { t0: 6_900, t1: 11_800 }], "0:09"],
  [[{ t0: 0, t1: 59_600 }], "1:00"],
  [[{ t0: 0, t1: 125_000 }], "2:05"],
])("adds up the time spoken, without the pauses: %j is %s", (speech, shown) => {
  expect(spokenDuration(speech)).toBe(shown);
});
