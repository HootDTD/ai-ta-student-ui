"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";

import { ApolloApiError } from "@/lib/apollo/api";
import { isStageErrorCode, stageErrorDetail, stageErrorTitle, transportDetail } from "@/lib/apollo/stageErrors";
import { DUR } from "@/lib/motion";

interface Props {
  error: ApolloApiError | Error | null;
  onDismiss?: () => void;
  /** One small line (the teaching session): fades in place, takes no room of its own. The copy is the same. */
  compact?: boolean;
  /** The error is this view's own failed send, and the text is still in the box. */
  unsent?: boolean;
}

const GENERIC_TITLE = "Something went wrong";

function titleFor(err: ApolloApiError | Error): string {
  if (!(err instanceof ApolloApiError)) return "Something went wrong";
  if (isStageErrorCode(err.errorCode)) return stageErrorTitle(err.errorCode);
  switch (err.errorCode) {
    case "parser_could_not_extract":
      return "I didn't understand that";
    case "filter_rejected":
      return "Apollo's response was blocked";
    case "malformed_equation":
      return "One of your equations couldn't be read";
    case "no_matching_concept":
      return "Apollo doesn't cover this topic yet";
    case "pool_exhausted":
      return "No more problems at that difficulty";
    case "session_frozen":
      return "This session is frozen";
    case "problem_not_found":
      return "This problem isn't available any more";
    default:
      return "Something went wrong";
  }
}

function detailFor(err: ApolloApiError | Error, unsent = false): string {
  const transport = transportDetail(err, unsent);
  if (transport) return transport;
  if (!(err instanceof ApolloApiError)) return err.message;
  const { errorCode, extra, message } = err;
  if (isStageErrorCode(errorCode)) return stageErrorDetail(errorCode, extra);
  switch (errorCode) {
    case "parser_could_not_extract":
      return `Could you rephrase what you said more precisely? We couldn't turn "${extra.utterance ?? ""}" into a structured knowledge entry.`;
    case "filter_rejected":
      return `Apollo tried to use "${extra.rejected_term ?? "a term"}" which you hadn't introduced. Please rephrase your last message and we'll try again.`;
    case "malformed_equation":
      return `The equation you taught as "${extra.symbolic ?? ""}" (labeled "${extra.entry_id ?? ""}") couldn't be parsed: ${extra.parse_error ?? ""}.`;
    case "no_matching_concept":
      return "The topic in your Hoot conversation isn't one Apollo has problems for yet. Go back to Hoot and keep studying.";
    case "pool_exhausted":
      return `Apollo has no more ${extra.difficulty ?? ""} problems for ${extra.concept_cluster_id ?? "this topic"}. Pick a different difficulty or end the session.`;
    case "session_frozen":
      return "This session has already been finalized; you can't make changes.";
    case "problem_not_found":
      return "Pick another one.";
    default:
      return message;
  }
}

// Machine strings interpolated into the detail copy, wrapped in <code> so a
// SymPy fragment or entry id reads as source, not prose. The copy itself is
// produced by `detailFor` above, unchanged; this only marks up the substrings.
function machineStrings(err: ApolloApiError | Error): string[] {
  if (!(err instanceof ApolloApiError) || err.errorCode !== "malformed_equation") return [];
  return [err.extra.symbolic, err.extra.entry_id, err.extra.parse_error]
    .filter((v): v is string => typeof v === "string" && v.length > 0);
}

function DetailText({ text, codes }: { text: string; codes: string[] }) {
  if (!codes.length) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let rest = text;
  let key = 0;
  while (rest.length) {
    let best = -1;
    let hit = "";
    for (const c of codes) {
      const i = rest.indexOf(c);
      if (i >= 0 && (best < 0 || i < best)) {
        best = i;
        hit = c;
      }
    }
    if (best < 0) {
      parts.push(rest);
      break;
    }
    if (best > 0) parts.push(rest.slice(0, best));
    parts.push(<code key={key++}>{hit}</code>);
    rest = rest.slice(best + hit.length);
  }
  return <>{parts}</>;
}

export default function ApolloErrorSurface({ error, onDismiss, compact, unsent }: Props) {
  const folded = useReducedMotion() ? { opacity: 0 } : { opacity: 0, height: 0 };
  if (compact) {
    const title = error ? titleFor(error) : "";
    const detail = error ? detailFor(error, unsent) : "";
    return (
      <AnimatePresence initial={false}>
        {error && (
          <motion.div
            key="apollo-error"
            role="alert"
            className="apollo-error-line"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DUR.swap }}
          >
            <p className="apollo-error-line__text">
              {/* The generic title says nothing the sentence does not; a specific one leads it. */}
              {(title !== GENERIC_TITLE || !detail) && <strong>{title}{detail ? ". " : ""}</strong>}
              <DetailText text={detail} codes={machineStrings(error)} />
            </p>
            {onDismiss && (
              <button onClick={onDismiss} type="button" className="icon-btn icon-btn--sm" aria-label="Dismiss">
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    );
  }
  return (
    <AnimatePresence initial={false}>
      {error && (
        <motion.div
          key="apollo-error"
          role="alert"
          className="notice fold apollo-error"
          data-tone="danger"
          initial={folded}
          animate={{ height: "auto", opacity: 1 }}
          exit={folded}
          transition={{ duration: DUR.fold }}
        >
          <strong className="notice__title">{titleFor(error)}</strong>
          <p className="apollo-error__detail">
            <DetailText text={detailFor(error, unsent)} codes={machineStrings(error)} />
          </p>
          {onDismiss && (
            <div>
              <button onClick={onDismiss} type="button" className="link link--ui">
                Dismiss
              </button>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
