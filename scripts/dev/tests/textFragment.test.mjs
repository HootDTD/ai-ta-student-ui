import test from "node:test";
import assert from "node:assert/strict";
import { fragmentTargets, withTextFragment } from "../../../lib/source/textFragment.ts";

const URL_ = "https://book.example/textbooks/micro/consumer/demand/demand_curves";
const LONG = "While we can draw the demand curve for any utility function, let’s look at the three canonical functions: Cobb-Douglas, perfect complements, and perfect substitutes.";

test("a long formula-free paragraph is targeted by its first and last words", () => {
  assert.deepEqual(fragmentTargets([LONG]), [{ start: "While we can draw the demand", end: "perfect complements, and perfect substitutes." }]);
  assert.equal(
    withTextFragment(URL_, [LONG]),
    URL_ + "#:~:text=While%20we%20can%20draw%20the%20demand,perfect%20complements%2C%20and%20perfect%20substitutes.",
  );
});

test("a short paragraph is targeted whole, with dashes and commas escaped", () => {
  const para = "Cobb-Douglas demand is a fixed share, always.";
  assert.deepEqual(fragmentTargets([para + " More words here"]), [{ start: "Cobb-Douglas demand is a fixed share, always. More words here" }]);
  assert.equal(
    withTextFragment(URL_, ["Cobb-Douglas demand is a fixed share, always."]),
    URL_ + "#:~:text=Cobb%2DDouglas%20demand%20is%20a%20fixed%20share%2C%20always.",
  );
});

test("paragraphs with mathematics, graph mentions and short lines are never targeted", () => {
  const passage = [
    "For a utility function $u(x_1,x_2)$ the MRS is found by taking the ratio of marginal utilities.",
    "Interactive graph: optimization cobb douglas.",
    "Too short to match.",
    "$$x_1^\\star = \\frac{a}{a+b}\\frac{m}{p_1}$$",
    "Therefore, to find the optimal bundle, we set the MRS equal to the price ratio and use the budget constraint.",
  ].join("\n\n");
  assert.deepEqual(fragmentTargets([passage]), [{ start: "Therefore, to find the optimal bundle,", end: "and use the budget constraint." }]);
  // Nothing to aim at: the link is the plain URL, which still opens the page.
  assert.equal(withTextFragment(URL_, ["Only $x_1$ and $x_2$ here, every paragraph has a formula in it."]), URL_);
  assert.equal(withTextFragment(URL_, []), URL_);
});

test("list items are separate targets, one target per passage, capped and de-duplicated", () => {
  const list = "- A first bullet that is long enough to be found\n- A second bullet that is also long enough";
  assert.deepEqual(fragmentTargets([list]), [{ start: "A first bullet that is long enough to be found" }]);
  const many = Array.from({ length: 6 }, (_, i) => `Passage number ${i} has six words in it.`);
  assert.equal(fragmentTargets(many).length, 3);
  assert.equal(fragmentTargets([LONG, LONG]).length, 1);
  // Same opening words, different endings: two different passages, two targets.
  const opening = "The demand curve for good one is";
  assert.equal(fragmentTargets([`${opening} downward sloping in its own price here.`, `${opening} flat when the goods are perfect substitutes.`]).length, 2);
  // Text that cannot be percent-encoded falls back to the plain URL.
  assert.equal(withTextFragment(URL_, ["A lone surrogate \ud800 in six words here."]), URL_);
  assert.equal((withTextFragment(URL_, many).match(/text=/g) ?? []).length, 3);
});

test("an existing fragment is kept and a stale directive replaced", () => {
  assert.equal(withTextFragment(URL_ + "#shifts", ["A sentence of at least six words."]), URL_ + "#shifts:~:text=A%20sentence%20of%20at%20least%20six%20words.");
  assert.equal(withTextFragment(URL_ + "#:~:text=old", ["A sentence of at least six words."]), URL_ + "#:~:text=A%20sentence%20of%20at%20least%20six%20words.");
});
