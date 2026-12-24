"use client";

import type { ComponentType, ReactNode } from "react";

import ApolloExamView from "@/components/apollo/ApolloExamView";
import ApolloTutorChat from "@/components/apollo/ApolloTutorChat";
import type { ApolloStage, ApolloStageViewProps } from "@/lib/apollo/stages";

const STAGE_VIEWS: Partial<Record<ApolloStage, ComponentType<ApolloStageViewProps>>> = {
  1: ApolloTutorChat,
  2: ApolloTutorChat,
  3: ApolloTutorChat,
  5: ApolloExamView,
};

/** The only place that picks a view by stage. `children` is Teach Apollo. */
export default function ApolloLadderView({
  stage,
  children,
  ...view
}: ApolloStageViewProps & { stage: ApolloStage; children: ReactNode }) {
  const View = STAGE_VIEWS[stage];
  return View ? <View key={view.sessionId} {...view} /> : <>{children}</>;
}
