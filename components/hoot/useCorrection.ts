import { useState } from "react";
import type { ConfirmedReading, Reading } from "@/lib/inputs/contract";

/** The student's corrections to the lines Hoot read. */
export function useCorrection({ lines: read, diagram }: Reading, busy: boolean, onUse: (confirmed: ConfirmedReading) => void) {
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [editing, setEditing] = useState<{ index: number; before: string } | null>(null);
  const lines = read.map(({ text, confidence }, index) => {
    const current = edits[index] ?? text;
    return {
      text: current,
      isEdited: current !== text,
      unsure: confidence === "low" && current === text,
      hasMath: `${text}${current}`.includes("$"),
      editing: editing?.index === index,
    };
  });
  const kept = lines.map(({ text }) => text.trim()).filter((text) => text !== "");
  const canUse = !busy && lines.some(({ isEdited }) => isEdited) && kept.length + diagram.length > 0;
  const change = (index: number, text: string) => setEdits((current) => ({ ...current, [index]: text }));

  return {
    lines,
    canUse,
    open: (index: number) => setEditing({ index, before: lines[index].text }),
    change,
    cancel: () => {
      if (editing !== null) change(editing.index, editing.before);
      setEditing(null);
    },
    use: () => {
      if (!canUse) return;
      setEditing(null);
      onUse({ lines: kept, diagram });
    },
  };
}
