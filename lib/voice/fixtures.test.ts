import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const generator = fileURLToPath(new URL("../../tests/e2e/support/makeWav.mjs", import.meta.url));
const directory = mkdtempSync(join(tmpdir(), "hoot-wav-"));

beforeAll(() => {
  execFileSync(process.execPath, [generator, directory]);
});

afterAll(() => {
  rmSync(directory, { recursive: true });
});

describe("audio fixtures", () => {
  it.each(["tone-bursts.wav", "silence.wav", "quiet-speech.wav"])("%s is what the generator writes", (name) => {
    expect(readFileSync(join(directory, name)).equals(readFileSync(join("tests/e2e/fixtures", name)))).toBe(true);
  });
});
