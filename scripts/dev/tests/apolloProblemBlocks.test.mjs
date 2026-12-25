import test from "node:test";
import assert from "node:assert/strict";
import { problemBlocks } from "../../../lib/apollo/problemBlocks.ts";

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
