"use client";
import { useId } from "react";
import { Card, CardGrid } from "@/components/ui/Cards";

export interface HootCoursesProps {
  classes: readonly { id: number; name: string; subject_name?: string }[];
  /** Saved chats per course id; a course with none reads "No chats yet". */
  chatCounts: ReadonlyMap<number, number>;
  currentClassId: number | null;
  loading: boolean;
  /** Opens the chatbot for that course. */
  onSelect: (classId: number) => void;
  /** Opens the Chats view filtered to that course (the card's chat count). */
  onOpenChats: (classId: number) => void;
}

/** The Courses view of the Hoot home: every enrolled course as a card that opens its chatbot. */
export function HootCourses({ classes, chatCounts, currentClassId, loading, onSelect, onOpenChats }: HootCoursesProps) {
  const titleId = useId();
  return <section className="hoot-courses" aria-labelledby={titleId}>
    <h1 className="t-display hoot-courses__title" id={titleId}>Courses</h1>
    {loading && <p className="t-small hoot-courses__note">Loading courses…</p>}
    {!loading && <CardGrid>
      {classes.map(cls => {
        const count = chatCounts.get(cls.id) ?? 0;
        const label = count === 1 ? "1 chat" : `${count} chats`;
        // The card opens the chatbot; its chat count is its own link into the course's past chats.
        return <Card key={cls.id} title={cls.name} meta={cls.subject_name && cls.subject_name !== cls.name ? cls.subject_name : undefined}
          current={cls.id === currentClassId} onOpen={() => onSelect(cls.id)}
          footer={count === 0
            ? <span className="t-label">No chats yet</span>
            : <button type="button" className="link link--chrome" aria-label={`${label} in ${cls.name}: view all`} onClick={() => onOpenChats(cls.id)}>{label}</button>} />;
      })}
    </CardGrid>}
  </section>;
}
