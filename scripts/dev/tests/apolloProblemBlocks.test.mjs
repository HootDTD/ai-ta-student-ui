import test from "node:test";
import assert from "node:assert/strict";
import { hasMarkdown, problemBlocks } from "../../../lib/apollo/problemBlocks.ts";
import { PROBLEM_BANK } from "../mock/fixtures/problem-bank.generated.mjs";
import { LATEX_PROBLEMS } from "../mock/fixtures/apollo-latex-problems.mjs";

const table = (text) => problemBlocks(text).find((b) => b.kind === "table");

test("a GFM table of given values is split out of the statement around it", () => {
  const text = "The measured values are:\n\n| Quantity | Value |\n| :--- | ---: |\n| Area | $A_1$ |\n| Speed | $v_1$ |\n\nFind the drop.";
  assert.deepEqual(problemBlocks(text), [
    { kind: "text", text: "The measured values are:" },
    { kind: "table", head: ["Quantity", "Value"], align: ["left", "right"], rows: [["Area", "$A_1$"], ["Speed", "$v_1$"]] },
    { kind: "text", text: "Find the drop." },
  ]);
});

test("a pipe inside maths or after a backslash does not split a cell", () => {
  const text = "| Name | Value |\n| --- | --- |\n| Size $|x|$ | a \\| b |\n| Cost | $\\{x | x > 0\\}$ |";
  assert.deepEqual(table(text).rows, [["Size $|x|$", "a | b"], ["Cost", "$\\{x | x > 0\\}$"]]);
});

test("currency dollars do not swallow the cell boundary", () => {
  const text = "| Good | Price |\n| --- | --- |\n| $5 a cup | $7 |";
  assert.deepEqual(table(text).rows, [["$5 a cup", "$7"]]);
  // Each row would fuse if a closing dollar could follow a space, or precede a digit.
  assert.deepEqual(table("| a | b |\n| --- | --- |\n| $5 and | $b$ |\n|$5|$7|").rows, [["$5 and", "$b$"], ["$5", "$7"]]);
});

test("text with pipes but no dash row stays text, unchanged", () => {
  for (const text of ["Find $|x|$ for x.", "| not a table |\njust a line", "a | b\n--- | ---", ""]) {
    assert.deepEqual(problemBlocks(text), text ? [{ kind: "text", text }] : []);
  }
});

test("a statement with lists, headings, emphasis, code or a bare table goes to the reply renderer", () => {
  for (const text of [
    "Do both:\n\n1. Find $v_2$.\n2. Find $P_2$.",
    "Assume:\n- no friction",
    "## Part A\nFind x.",
    "Treat the water as **incompressible**.",
    "Run `solve(x)` and report it.",
    "```\nx = 1\n```",
    "a | b\n--- | ---\n1 | 2",
  ]) {
    assert.equal(hasMarkdown(text), true, text);
  }
});

test("a plain statement keeps the plain renderer, so it looks as before", () => {
  for (const text of [
    "Evaluate x**2 + y**2 at x = 1.",
    "Find 2 * 3 * x, where x > 0.",
    "A ball falls\n-5 m/s is its speed.",
    "Find $|x|$ for x.\n\n$$\n- x\n$$",
  ]) {
    assert.equal(hasMarkdown(text), false, text);
  }
});

test("of the packaged statements, only the one written with a list and bold leaves the plain renderer", () => {
  const packaged = [...PROBLEM_BANK.flatMap((s) => s.concepts.flatMap((c) => c.problems)), ...LATEX_PROBLEMS];
  const rendered = (p) => problemBlocks(p.problem_text).some((b) => b.kind === "text" && hasMarkdown(b.text));
  assert.deepEqual(packaged.filter(rendered).map((p) => p.id), ["explog_two_parts_list"]);
});
