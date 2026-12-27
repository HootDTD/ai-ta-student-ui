import { expect, it } from "vitest";
import { failureMessage, formatDuration, statusText } from "./messages";

const BLOCKED = { name: "failed", failure: "blocked" } as const;
const IPAD_ADVICE = "Tap the page menu in the address bar, then Website Settings, and allow Microphone.";
const MAC_ADVICE = "Open Safari, Settings for This Website, and allow Microphone.";
const OTHER_ADVICE = "Allow it in your browser's site settings.";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";

it.each([
  ["Safari on iPad", `${MAC} Version/18.5 Safari/605.1.15`, 5, IPAD_ADVICE],
  ["Safari on iPhone", `${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`, 5, IPAD_ADVICE],
  ["Safari on Mac", `${MAC} Version/18.5 Safari/605.1.15`, 0, MAC_ADVICE],
  ["Chrome on Mac", `${MAC} Chrome/143.0.0.0 Safari/537.36`, 0, OTHER_ADVICE],
  ["Chrome on iPhone", `${IPHONE} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, 5, OTHER_ADVICE],
  ["Edge on iPhone", `${IPHONE} Version/18.0 EdgiOS/143.0.0.0 Mobile/15E148 Safari/604.1`, 5, OTHER_ADVICE],
])("tells a student using %s how to allow the microphone", (_, userAgent, maxTouchPoints, advice) => {
  const { text } = failureMessage(BLOCKED, { userAgent, maxTouchPoints });
  expect(text).toBe(`Microphone access is blocked. ${advice}`);
});

it("writes a duration as minutes and seconds", () => {
  expect([0, 9, 72, 600].map(formatDuration)).toEqual(["0:00", "0:09", "1:12", "10:00"]);
});

it("adds the warning to the status in the last minute (V-5)", () => {
  expect(statusText({ name: "listening", signal: "quiet", lastMinute: false })).toBe("Listening");
  expect(statusText({ name: "listening", signal: "quiet", lastMinute: true })).toBe("Listening. 1\u00a0minute\u00a0left");
});
