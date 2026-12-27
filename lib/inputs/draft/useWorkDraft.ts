import { useEffect, useState } from "react";
import { type WorkDraft, createWorkDraft } from "./workDraft";

/** One work draft for as long as the page lives, kept in this tab. */
export function useWorkDraft(): WorkDraft {
  const [draft] = useState(createWorkDraft);
  useEffect(() => {
    draft.keepIn(sessionStorage);
    const flushWhenHidden = () => {
      if (document.visibilityState === "hidden") draft.flush();
    };
    document.addEventListener("visibilitychange", flushWhenHidden);
    return () => {
      document.removeEventListener("visibilitychange", flushWhenHidden);
      draft.flush();
    };
  }, [draft]);
  return draft;
}
