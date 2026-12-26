import { useCallback, useEffect, useState } from "react";
import { authHeaders, loadStoredSession } from "@/app/lib/auth";
import type { StoredSketch } from "@/lib/chat/messages";

const load = async (url: string): Promise<Blob | "failed"> => {
  try {
    const response = await fetch(url, { headers: authHeaders(loadStoredSession()?.access_token), cache: "no-store" });
    return response.ok ? await response.blob() : "failed";
  } catch (error) {
    if (error instanceof TypeError) return "failed";
    throw error;
  }
};

/** The picture of a stored sketch. An `<img src>` cannot carry the bearer token, so it is fetched. */
export function useStoredSketch({ chatId, turnId }: StoredSketch) {
  const url = `/api/chats/${encodeURIComponent(chatId)}/turns/${encodeURIComponent(turnId)}/sketch`;
  const [picture, setPicture] = useState<Blob | "failed" | null>(null);
  const retry = useCallback(() => load(url).then(setPicture), [url]);
  useEffect(() => void retry(), [retry]);
  return { blob: picture === "failed" ? null : picture, failed: picture === "failed", retry };
}
