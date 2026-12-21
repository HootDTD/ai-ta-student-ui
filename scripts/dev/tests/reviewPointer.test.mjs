import test from "node:test";
import assert from "node:assert/strict";
import { reviewChipMeta } from "../../../lib/apollo/reviewPointer.ts";

test("a PDF pointer keeps its page, upload and document; no web fields", () => {
  assert.deepEqual(reviewChipMeta({ doc_id: 91, label: "[Notes, p. 4]", page: 4, upload_id: 17 }), {
    label: "[Notes, p. 4]",
    doc_type: "Course material",
    file: "Notes, p. 4",
    page: 4,
    upload_id: 17,
    doc_id: 91,
    source_url: null,
    section: null,
    chunk_ids: [],
  });
});

test("the page is appended only when the label does not already carry it", () => {
  assert.equal(reviewChipMeta({ doc_id: 1, label: "[Textbook]", page: 12 }).label, "[Textbook, p. 12]");
  assert.equal(reviewChipMeta({ doc_id: 1, label: "Textbook, p. 12", page: 12 }).label, "[Textbook, p. 12]");
  assert.equal(reviewChipMeta({ doc_id: 1, label: "[Slides]", page: null }).label, "[Slides]");
});

test("a web section pointer carries its link, number and passages, and never gains a page", () => {
  const meta = reviewChipMeta({
    doc_id: 31,
    label: "[Demand Functions for Cobb-Doug, §8.2]",
    page: null,
    upload_id: null,
    source_url: "https://book.example/micro/demand/cobb_douglas",
    section: "8.2",
    chunk_ids: [7, 8],
  });
  assert.equal(meta.label, "[Demand Functions for Cobb-Doug, §8.2]");
  assert.equal(meta.page, null);
  assert.equal(meta.upload_id, null);
  assert.equal(meta.doc_id, 31);
  assert.equal(meta.source_url, "https://book.example/micro/demand/cobb_douglas");
  assert.equal(meta.section, "8.2");
  assert.deepEqual(meta.chunk_ids, [7, 8]);
});

test("a pointer from a backend that predates web sources maps as before", () => {
  const meta = reviewChipMeta({ doc_id: "chunk-1", label: "[Textbook, p. 18]", page: 18 });
  assert.equal(meta.upload_id, null);
  assert.equal(meta.source_url, null);
  assert.equal(meta.section, null);
  assert.deepEqual(meta.chunk_ids, []);
  // junk in place of the list never reaches the chip
  assert.deepEqual(reviewChipMeta({ doc_id: 1, label: "[T]", page: null, chunk_ids: null }).chunk_ids, []);
});
