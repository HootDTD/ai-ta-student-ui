import { vi } from "vitest";

/** A tab's storage that refuses values longer than `capacity`. */
export const createStorage = (capacity: number) => {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    key: (index: number) => [...values.keys()].at(index) ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => {
      if (value.length > capacity) throw new DOMException("full", "QuotaExceededError");
      values.set(key, value);
    }),
    removeItem: (key: string) => void values.delete(key),
    clear: () => values.clear(),
  };
};
