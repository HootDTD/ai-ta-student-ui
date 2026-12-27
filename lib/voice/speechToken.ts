import { authHeaders, loadStoredSession } from "@/app/lib/auth";
import { speechTokenSchema, type SpeechTokenRequest } from "@/lib/inputs/contract";

export type TokenFailure = "unavailable" | "busy" | "connection_lost";

type TokenResult = { ok: true; token: string } | { ok: false; reason: TokenFailure };

const BUSY = 429;

export const requestSpeechToken = async (courseId: number, signal: AbortSignal): Promise<TokenResult> => {
  const request: SpeechTokenRequest = { notice: "voice-2", search_space_id: courseId };
  try {
    const response = await fetch("/api/speech/token", {
      method: "POST",
      headers: authHeaders(loadStoredSession()?.access_token, true),
      body: JSON.stringify(request),
      signal,
    });
    if (!response.ok) return { ok: false, reason: response.status === BUSY ? "busy" : "unavailable" };
    const parsed = speechTokenSchema.safeParse(await response.json());
    return parsed.success ? { ok: true, token: parsed.data.token } : { ok: false, reason: "unavailable" };
  } catch (error) {
    if (error instanceof SyntaxError) return { ok: false, reason: "unavailable" };
    if (error instanceof TypeError || error instanceof DOMException) return { ok: false, reason: "connection_lost" };
    throw error;
  }
};
