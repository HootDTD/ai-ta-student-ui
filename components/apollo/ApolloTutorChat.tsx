"use client";

import { useEffect } from "react";

import { STAGE_NAMES, sessionStage, type ApolloStageViewProps } from "@/lib/apollo/stages";

export default function ApolloTutorChat({ state, onHasConversation, onBackToProblems }: ApolloStageViewProps) {
  useEffect(() => onHasConversation(false), [onHasConversation]);
  return (
    <div className="apollo-stage-view">
      <div className="scroller">
        <div className="folio apollo-page-note">
          <h1 className="t-h2">{STAGE_NAMES[sessionStage(state)]}</h1>
          <p className="t-lead">This stage isn&apos;t available yet.</p>
          <div className="actions">
            <button type="button" className="btn btn--sm" onClick={onBackToProblems}>
              Back to problems
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
