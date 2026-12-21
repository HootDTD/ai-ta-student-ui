import test from "node:test";
import assert from "node:assert/strict";
import { citedChunkIds, graphFrameUrl, siteName, splitAtGraph } from "../../../lib/source/section.ts";
import { externalSourceUrl } from "../../../lib/text/citations.ts";

test("cited chunk ids: positive integers only, duplicates dropped, order kept", () => {
  assert.deepEqual(citedChunkIds("12,13"), [12, 13]);
  assert.deepEqual(citedChunkIds("1,,x,0,2,2,-3,1.5, 7 "), [1, 2, 7]);
  assert.deepEqual(citedChunkIds(""), []);
  assert.deepEqual(citedChunkIds(null), []);
});

test("the text is split at the line that names the chunk's graph", () => {
  const text = "Before the graph.\n\nInteractive graph: demand cobb douglas.\n\nAfter the graph.";
  assert.deepEqual(splitAtGraph(text, "demand cobb douglas"), ["Before the graph.", "After the graph."]);
  // No tail.
  assert.deepEqual(splitAtGraph("Before.\n\nInteractive graph: g.", "g"), ["Before.", ""]);
  // The title does not match: the first graph line is used.
  assert.deepEqual(splitAtGraph("A.\n\nInteractive graph: other.\n\nB.", "g"), ["A.", "B."]);
  assert.deepEqual(splitAtGraph("A.\n\nInteractive graph: other.\n\nB.", null), ["A.", "B."]);
  // No graph line: everything stays before, so the graph follows the text.
  assert.deepEqual(splitAtGraph("Just text.\n\nMore text.", "g"), ["Just text.\n\nMore text.", ""]);
  // A sentence that merely mentions the phrase mid-line is not a graph line.
  assert.deepEqual(splitAtGraph("See the Interactive graph: g. above.", "g"), ["See the Interactive graph: g. above.", ""]);
});

test("a graph is framed only from the section's own site, over https", () => {
  const source = "https://book.example/textbooks/micro/demand";
  assert.equal(graphFrameUrl("https://book.example/graphs/demand/cobb", source), "https://book.example/graphs/demand/cobb");
  for (const bad of [
    "http://book.example/graphs/x",        // not https: blank frame on an https page
    "https://evil.example/graphs/x",       // another site
    "https://book.example.evil.example/x", // lookalike host
    "https://book.example:8443/graphs/x",  // another origin
    "javascript:alert(1)",
    "/graphs/x",
    "",
    null,
  ]) assert.equal(graphFrameUrl(bad, source), null, String(bad));
  assert.equal(graphFrameUrl("https://book.example/graphs/x", null), null);
  assert.equal(graphFrameUrl("https://book.example/graphs/x", "not a url"), null);
});

test("URLs that do not parse never reach a link or the site name", () => {
  for (const bad of ["https://:443/x", "http://[", "https://%", "https://exa%mple.com/"]) {
    assert.equal(externalSourceUrl(bad), null, bad);
    assert.equal(siteName(bad), null, bad);
  }
  assert.equal(siteName("https://www.book.example/a"), "book.example");
  assert.equal(externalSourceUrl("https://x.example/it's"), "https://x.example/it's");
});
