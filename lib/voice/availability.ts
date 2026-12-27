import { authHeaders, loadStoredSession } from "@/app/lib/auth";
import { speechStatusSchema } from "@/lib/inputs/contract";

export const isSpeechAvailable = async (): Promise<boolean> => {
  try {
    const response = await fetch("/api/speech/status", { headers: authHeaders(loadStoredSession()?.access_token) });
    if (!response.ok) return false;
    const status = speechStatusSchema.safeParse(await response.json());
    return status.success && status.data.available;
  } catch (error) {
    if (error instanceof TypeError || error instanceof SyntaxError) return false;
    throw error;
  }
};
