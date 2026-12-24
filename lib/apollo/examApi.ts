// The Exam's own calls (stage 5). Its Done is `finishTeaching` in ./api.

import { apolloErrorFromBody, apolloHeaders, readErrorBody } from "./api";

export async function sendExamMessage(
  sessionId: number,
  message: string,
): Promise<{ received: boolean; message: { id: number; turn_index: number; content: string } }> {
  const res = await fetch(`/api/apollo/sessions/${sessionId}/exam/message`, {
    method: "POST",
    headers: apolloHeaders(true),
    body: JSON.stringify({ message }),
  });
  if (!res.ok) throw apolloErrorFromBody(await readErrorBody(res), res.status, res.statusText);
  return res.json();
}
