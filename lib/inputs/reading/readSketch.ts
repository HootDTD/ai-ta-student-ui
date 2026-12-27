import { authHeaders, loadStoredSession } from "@/app/lib/auth";
import { readingSchema, type Reading, type Work } from "@/lib/inputs/contract";

/** Why a sketch was not read. "unreadable": the drawing itself; "busy": too many reads; "failed": try again. */
export type ReadFailure = "unreadable" | "busy" | "failed";

export type ReadResult = { ok: true; reading: Reading } | { ok: false; reason: ReadFailure | "cancelled" };

const BUSY = 429;
const REFUSED = 422;

const isUnreadable = async (response: Response): Promise<boolean> => {
  const body: unknown = await response.json().catch(() => null);
  return typeof body === "object" && body !== null && "detail" in body && body.detail === "sketch_unreadable";
};

/** Has a sketch read into text. Nothing is stored: the text goes into the student's own message. */
export const requestSketchReading = async (courseId: number, work: Work, signal: AbortSignal): Promise<ReadResult> => {
  try {
    const response = await fetch("/api/work/read", {
      method: "POST",
      headers: authHeaders(loadStoredSession()?.access_token, true),
      body: JSON.stringify({ search_space_id: courseId, work }),
      signal,
    });
    if (response.status === BUSY) return { ok: false, reason: "busy" };
    if (response.status === REFUSED && (await isUnreadable(response))) return { ok: false, reason: "unreadable" };
    if (!response.ok) return { ok: false, reason: "failed" };
    const parsed = readingSchema.safeParse(await response.json());
    return parsed.success ? { ok: true, reading: parsed.data } : { ok: false, reason: "failed" };
  } catch (error) {
    if (signal.aborted) return { ok: false, reason: "cancelled" };
    if (error instanceof TypeError || error instanceof SyntaxError || error instanceof DOMException) return { ok: false, reason: "failed" };
    throw error;
  }
};
