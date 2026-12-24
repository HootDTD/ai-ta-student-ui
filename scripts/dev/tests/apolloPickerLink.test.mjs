import test from "node:test";
import assert from "node:assert/strict";
import { pickerHref, pickerTarget } from "../../../lib/apollo/pickerLink.ts";

const query = (href) => new URL(href, "http://ui.local").searchParams;
const target = (search) => pickerTarget(new URLSearchParams(search));

test("a picker link reads back as the same concept, stage and difficulty", () => {
  assert.equal(
    pickerHref({ classId: 3, conceptId: 14, stage: 5, difficulty: "hard" }),
    "/apollo?class=3&concept=14&stage=5&difficulty=hard",
  );
  for (const stage of [1, 2, 3, 4, 5]) {
    for (const difficulty of ["intro", "standard", "hard"]) {
      const params = query(pickerHref({ classId: 3, conceptId: 14, stage, difficulty }));
      assert.equal(params.get("class"), "3");
      assert.deepEqual(pickerTarget(params), { conceptId: 14, stage, difficulty });
    }
  }
});

test("a link without a positive whole concept id has no target", () => {
  for (const search of ["class=3", "concept=", "concept=0", "concept=-2", "concept=1.5", "concept=abc", "concept=1e3"]) {
    assert.equal(target(`${search}&stage=5&difficulty=hard`), null, search);
  }
});

test("a bad stage or difficulty is dropped and the concept kept", () => {
  for (const stage of ["0", "6", "5.0", "exam", ""]) {
    assert.deepEqual(target(`concept=14&stage=${stage}&difficulty=hard`), { conceptId: 14, difficulty: "hard" }, stage);
  }
  for (const difficulty of ["easy", "Hard", ""]) {
    assert.deepEqual(target(`concept=14&stage=5&difficulty=${difficulty}`), { conceptId: 14, stage: 5 }, difficulty);
  }
});

test("what is not known is left out of the link, and without a concept it is the course link", () => {
  assert.equal(pickerHref({ classId: 3, conceptId: 14 }), "/apollo?class=3&concept=14");
  for (const conceptId of [null, undefined]) {
    assert.equal(pickerHref({ classId: 3, conceptId, stage: 5, difficulty: "hard" }), "/apollo?class=3");
  }
});
