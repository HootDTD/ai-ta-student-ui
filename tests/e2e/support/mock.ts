export const MOCK_URL = "http://127.0.0.1:8787";

async function control(path: string): Promise<void> {
  const response = await fetch(`${MOCK_URL}/__mock/${path}`);
  if (!response.ok) throw new Error(`Mock control ${path} failed: ${await response.text()}`);
}

/** Back to the seeded chats and to the switches the mock started with. */
export const resetMock = () => control("reset");

/** Flip a switch of `scripts/dev/mock/lib/config.mjs`, such as `speech=off`. It applies to every page. */
export const setMock = (setting: string) => control(`set?${setting}`);
