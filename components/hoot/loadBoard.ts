export type BoardModule = typeof import("@/components/whiteboard");

/** Plain `import()`: `next/dynamic` would throw a failed load during render and take the page down with it. */
export const loadBoard = async (): Promise<BoardModule | null> => {
  try {
    return await import("@/components/whiteboard");
  } catch (error) {
    if (error instanceof Error) return null;
    throw error;
  }
};
