import { describe, expect, it } from "vitest";
import { drawn, said } from "./tests/live";
import { versionOf } from "./liveWork";
import { decide, type Moment } from "./policy";

const work = { events: [drawn("a", 90_000)], speech: [] };
const stuck = { events: [], speech: [said("I'm stuck", 95_000)] };
const boundary: Moment = {
  now: 100_000,
  quietSince: 97_000,
  requestedAt: 95_000,
  hintedAt: -Infinity,
  isHintOpen: false,
  observed: "",
  work,
};
const at = (fields: Partial<Moment>) => decide({ ...boundary, ...fields });

describe("when Hoot is consulted (L-4)", () => {
  it("is at new work after 3 s without speech or pen, 5 s after the last time", () => {
    expect(at({})).toEqual({ do: "consult", impasse: false });
  });

  it.each([
    ["the student is active", { quietSince: null }],
    ["the pause is shorter than 3 s", { quietSince: 97_001 }],
    ["the last request is less than 5 s old", { requestedAt: 95_001 }],
    ["Hoot has seen all of it", { observed: versionOf(work) }],
    ["there is nothing to see", { work: { events: [], speech: [] } }],
  ])("is not while %s", (_, fields) => {
    expect(at(fields)).toEqual({ do: "wait" });
  });
});

describe("when Hoot may hint (L-5)", () => {
  it("needs a sign of an impasse", () => {
    expect(at({ work: stuck })).toEqual({ do: "consult", impasse: true });
  });

  it("is at most once in 60 s", () => {
    expect(at({ work: stuck, hintedAt: 40_001 })).toEqual({ do: "consult", impasse: false });
    expect(at({ work: stuck, hintedAt: 40_000 })).toEqual({ do: "consult", impasse: true });
  });

  it("leaves an open hint alone until there is another impasse", () => {
    expect(at({ isHintOpen: true })).toEqual({ do: "wait" });
    expect(at({ isHintOpen: true, work: stuck, hintedAt: 40_001 })).toEqual({ do: "wait" });
    expect(at({ isHintOpen: true, work: stuck, hintedAt: 40_000 })).toEqual({ do: "consult", impasse: true });
  });
});
