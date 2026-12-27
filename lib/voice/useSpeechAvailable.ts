import { useEffect, useState } from "react";
import { isSpeechAvailable } from "./availability";

/** Whether the server can turn speech into text. Asked once per sign-in; false until it answers. */
export function useSpeechAvailable(signedIn: boolean): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!signedIn) return;
    let isCurrent = true;
    void isSpeechAvailable().then((answer) => {
      if (isCurrent) setAvailable(answer);
    });
    return () => {
      isCurrent = false;
      setAvailable(false);
    };
  }, [signedIn]);
  return available;
}
