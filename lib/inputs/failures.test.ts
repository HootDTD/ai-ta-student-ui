import { expect, it } from "vitest";
import { failureNotice } from "./failures";

it("says what happened and that the work is kept (C-6, S-4)", () => {
  expect(failureNotice("not_sent", "sketch").text).toBe("Message not sent. Your sketch and explanation are still here.");
  expect(failureNotice("sketch_unreadable", "sketch").text).toBe("Hoot couldn't read this sketch. Your sketch and explanation are still here.");
  expect(failureNotice("sketch_unreadable", "speech").text).toBe("Hoot couldn't follow this explanation. Your words are still here.");
  expect(failureNotice("pipeline_failed", "correction").text).toBe("Hoot couldn't answer this correction. Your edited lines are still here.");
});

it("offers to send again only what could succeed", () => {
  expect(failureNotice("too_many_shapes", "sketch").canResend).toBe(false);
  expect(failureNotice("not_sent", "sketch").canResend).toBe(true);
});
