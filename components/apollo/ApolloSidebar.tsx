"use client";

// Apollo's navigation for the browse page, organised like Hoot's: actions on top, then the student's courses,
// then the current course's concepts. The shared `ui/Sheet` makes it an in-layout rail at ≥1200px and a left
// sheet below; its visibility follows the top bar's sidebar button.

import { Book, ChartNoAxesColumn, LibraryBig, MessageSquare } from "lucide-react";
import type { ApolloClassOption, ApolloConceptSummary } from "@/lib/apollo/api";
import { Sheet } from "@/components/ui/Sheet";
import { SideNav, SideNavGroup, SideNavMore, SideNavNote, SideNavRow, SideNavSection, useSideNavFolds } from "@/components/shell/SideNav";
import MathMarkdown from "@/components/MathMarkdown";

interface Props {
  /** null while loading. */
  classes: ApolloClassOption[] | null;
  classId: number | null;
  /** The current course's concepts; null while loading (or with no course). */
  concepts: ApolloConceptSummary[] | null;
  conceptId: number | null;
  /** "courses" marks the Courses row as the current page. */
  view: "courses" | "concepts" | "problems";
  onOpenCourses: () => void;
  /** Omitted with no course selected: the row is not rendered. */
  onProgress?: () => void;
  /** Omitted under APOLLO_ONLY. */
  onAskHoot?: () => void;
  onSelectClass: (id: number) => void;
  onSelectConcept: (id: number) => void;
  /** The concept cards of the current course. */
  onViewAllConcepts: () => void;
  open: boolean;
  onClose: () => void;
}

const FOLDED_KEY = "apollo_rail_folded_v1";
/** The Concepts section lists this many; the rest are one click away on the course's concepts page. */
const SHOWN = 10;

export default function ApolloSidebar({ classes, classId, concepts, conceptId, view, onOpenCourses, onProgress, onAskHoot, onSelectClass, onSelectConcept, onViewAllConcepts, open, onClose }: Props) {
  const folds = useSideNavFolds(FOLDED_KEY);
  // The open concept stays in view even when it is past the first few.
  const shown = concepts && concepts.findIndex(c => c.concept_id === conceptId) >= SHOWN ? concepts : (concepts ?? []).slice(0, SHOWN);

  return (
    <div className="apollo-rail-slot">
      <Sheet open={open} onClose={onClose} title="Courses and concepts" side="left">
        <SideNav label="Courses and concepts">
          <SideNavGroup>
            <SideNavRow icon={<LibraryBig size={18} aria-hidden="true" />} current={view === "courses" && "page"} onClick={onOpenCourses}>Courses</SideNavRow>
            {onProgress && <SideNavRow icon={<ChartNoAxesColumn size={18} aria-hidden="true" />} onClick={onProgress}>My progress</SideNavRow>}
            {onAskHoot && <SideNavRow icon={<MessageSquare size={18} aria-hidden="true" />} onClick={onAskHoot}>Ask Hoot</SideNavRow>}
          </SideNavGroup>

          <SideNavSection label="Your courses" folded={folds.isFolded("courses")} onToggle={() => folds.toggle("courses")}>
            {classes === null && <SideNavNote>Loading courses…</SideNavNote>}
            {(classes ?? []).map(cls =>
              <SideNavRow key={cls.id} icon={<Book size={18} aria-hidden="true" />} current={cls.id === classId} onClick={() => onSelectClass(cls.id)}>{cls.name}</SideNavRow>)}
          </SideNavSection>

          {classId != null && <SideNavSection label="Concepts" folded={folds.isFolded("concepts")} onToggle={() => folds.toggle("concepts")}>
            {concepts === null && <SideNavNote>Loading concepts…</SideNavNote>}
            {concepts !== null && concepts.length === 0 && <SideNavNote>No concepts yet</SideNavNote>}
            {shown.map(c =>
              <SideNavRow key={c.concept_id} current={view === "problems" && c.concept_id === conceptId} onClick={() => onSelectConcept(c.concept_id)}>
                <MathMarkdown kind="authored">{c.display_name}</MathMarkdown>
              </SideNavRow>)}
            {concepts !== null && concepts.length > shown.length && <SideNavMore onClick={onViewAllConcepts}>View all {concepts.length}</SideNavMore>}
          </SideNavSection>}
        </SideNav>
      </Sheet>
    </div>
  );
}
