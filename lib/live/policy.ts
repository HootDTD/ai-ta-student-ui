import { showsImpasse } from "./impasse";
import { hasWork, type LiveWork, versionOf } from "./liveWork";

export type Moment = {
  now: number;
  quietSince: number | null;
  requestedAt: number;
  hintedAt: number;
  isHintOpen: boolean;
  observed: string;
  work: LiveWork;
};

type Decision = { do: "wait" } | { do: "consult"; impasse: boolean };

const QUIET_MS = 3_000;
const BETWEEN_REQUESTS_MS = 5_000;
const BETWEEN_HINTS_MS = 60_000;

const WAIT: Decision = { do: "wait" };

export const decide = ({ now, quietSince, requestedAt, hintedAt, isHintOpen, observed, work }: Moment): Decision => {
  if (quietSince === null || now - quietSince < QUIET_MS || now - requestedAt < BETWEEN_REQUESTS_MS) return WAIT;
  if (versionOf(work) === observed || !hasWork(work)) return WAIT;
  const impasse = now - hintedAt >= BETWEEN_HINTS_MS && showsImpasse(work, now);
  return isHintOpen && !impasse ? WAIT : { do: "consult", impasse };
};
