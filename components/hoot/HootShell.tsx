"use client";
import { Sheet } from "@/components/ui/Sheet";

export interface HootShellProps {
  topBar: React.ReactNode;
  /** Classes-and-chats rail content. ui/Sheet makes it an in-layout column at lg and a left sheet below. */
  rail: React.ReactNode;
  railOpen: boolean;
  onCloseRail: () => void;
  /** Scroller ref + scroll handler for follow mode. */
  scrollerRef: React.Ref<HTMLDivElement>;
  onScroll?: () => void;
  children: React.ReactNode;
  /** Sits above the composer inside the dock (Jump to latest, notices). */
  overlay?: React.ReactNode;
  /** Omitted (Courses view): no dock is rendered. */
  dock?: React.ReactNode;
}

/** `.shell` grid: rail | main (top bar / scroller / dock) | (empty side column). The dock is pinned by layout. */
export function HootShell({ topBar, rail, railOpen, onCloseRail, scrollerRef, onScroll, children, overlay, dock }: HootShellProps) {
  return <div className="shell hoot">
    <div className="hoot__rail-slot"><Sheet open={railOpen} onClose={onCloseRail} title="Courses and chats" side="left">{rail}</Sheet></div>
    <main className="main">
      {topBar}
      <div className="scroller" ref={scrollerRef} onScroll={onScroll}>
        <div className="folio">{children}</div>
      </div>
      {dock != null && <div className="dock">
        <div className="folio dock__inner">{overlay}{dock}</div>
      </div>}
    </main>
    <span />
  </div>;
}
