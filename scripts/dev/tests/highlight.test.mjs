import test from "node:test";
import assert from "node:assert/strict";
import { highlightRects } from "../../../lib/source/highlight.ts";

// One text item per line, 10pt type, 5pt per character, lines 14pt apart.
const page = (...lines) => lines.map((str, i) => ({ str, transform: [10, 0, 0, 10, 72, 700 - i * 14], width: str.length * 5, height: 10 }));

test("highlights the excerpt across lines and nothing else", () => {
  const items = page(
    "Chapter 3 Fluid Statics. The net force on any",
    "body is zero. The balloon is at rest, so the net",
    "force is zero and buoyancy equals its weight.",
    "Example 3.2 asks what the net force is on a body.",
  );
  const rects = highlightRects(items, ["The balloon is at rest, so the net force is zero and buoyancy equals its weight."]);
  assert.equal(rects.length, 2);
  // line 2 starts at "The balloon", line 3 runs to "weight"
  assert.equal(rects[0][0], 72 + "body is zero. ".length * 5);
  assert.equal(rects[1][0], 72);
  assert.equal(rects[1][2], 72 + "force is zero and buoyancy equals its weight".length * 5);
  assert.ok(rects.every(r => r[1] > 700 - 3 * 14));   // line 4 shares "the net force" but is not painted
});

test("tolerates case, accents, ligatures and a stray word", () => {
  const items = page("The ﬂow is STEADY, [12] incompressible and inviscid along a streamline.");
  const rects = highlightRects(items, ["the flow is steady incompressible and inviscid along a streamline"]);
  assert.equal(rects.length, 1);
});

test("returns nothing when the excerpt is not on the page", () => {
  assert.deepEqual(highlightRects(page("Bernoulli relates pressure and speed."), ["Buoyancy equals the weight of displaced fluid"]), []);
  assert.deepEqual(highlightRects(page("anything"), []), []);
});
