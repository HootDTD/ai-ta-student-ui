import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWakeLock } from "./wakeLock";

const lock = { release: vi.fn(async () => undefined) };
const request = vi.fn(async () => lock);
const page = Object.assign(new EventTarget(), { visibilityState: "visible" });

const setVisibility = async (visibilityState: string) => {
  page.visibilityState = visibilityState;
  page.dispatchEvent(new Event("visibilitychange"));
  await Promise.resolve();
};

const hold = async () => {
  const wakeLock = createWakeLock();
  wakeLock.setHeld(true);
  await Promise.resolve();
  return wakeLock;
};

beforeEach(() => {
  vi.stubGlobal("navigator", { wakeLock: { request } });
  vi.stubGlobal("document", page);
  page.visibilityState = "visible";
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("wake lock (V-18)", () => {
  it("takes the screen lock once however often it is asked to, and gives it back", async () => {
    const wakeLock = await hold();
    wakeLock.setHeld(true);
    expect(request).toHaveBeenCalledExactlyOnceWith("screen");

    wakeLock.setHeld(false);
    expect(lock.release).toHaveBeenCalledOnce();
  });

  it("takes the lock again when the tab becomes visible, but not after it was released", async () => {
    const wakeLock = await hold();
    await setVisibility("hidden");
    expect(request).toHaveBeenCalledTimes(1);
    await setVisibility("visible");
    expect(request).toHaveBeenCalledTimes(2);

    wakeLock.setHeld(false);
    await setVisibility("visible");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("gives back a lock that was granted after the release", async () => {
    const granted = Promise.withResolvers<typeof lock>();
    request.mockReturnValueOnce(granted.promise);
    const wakeLock = await hold();
    wakeLock.setHeld(false);
    granted.resolve(lock);
    await vi.waitFor(() => expect(lock.release).toHaveBeenCalledOnce());
  });

  it("carries on when the browser refuses or has no wake lock", async () => {
    request.mockRejectedValueOnce(new DOMException("Low battery", "NotAllowedError"));
    await hold();
    vi.stubGlobal("navigator", {});
    await hold();
    expect(request).toHaveBeenCalledOnce();
  });
});
