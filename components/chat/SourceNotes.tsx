"use client";

import { CitationChip, type CitationMeta } from "@/components/CitationChip";
import { citationLabels } from "@/components/MathMarkdown";

const norm = (s: string) => s.replace(/\s+/g, " ").trim().replace(/^\[(.*)\]$/, "$1").trim().replace(/§ /g, "§").toLowerCase();

/**
 * The single row of numbered source chips under a `kind="model"` answer whose caller
 * holds citation metadata (DESIGN.md 3.10). Pair with `<MathMarkdown notes={false}>`.
 * Chips follow the superscript numerals (first appearance of each bracket marker);
 * metadata the text never cites follows after. `linkable={false}` renders plain labels.
 */
export function SourceNotes({ text, citations, linkable }: { text: string; citations: CitationMeta[]; linkable: boolean }) {
  const used = new Set<number>();
  const rows: CitationMeta[] = citationLabels(text).map(label => {
    const i = citations.findIndex((m, j) => !used.has(j) && norm(m.label ?? "") === norm(label));
    if (i < 0) return { label };
    used.add(i);
    return { ...citations[i], label };
  });
  citations.forEach((m, j) => {
    const label = m.label?.trim().replace(/^\[(.*)\]$/, "$1");
    if (!used.has(j) && label && !rows.some(r => norm(r.label) === norm(label))) rows.push({ ...m, label });
  });
  if (!rows.length) return null;
  return (
    <section className="sources" aria-label="Sources">
      <p className="t-label">Sources</p>
      <ol>
        {rows.map((m, i) => (
          <CitationChip key={i} meta={linkable ? m : { label: m.label }} index={i + 1} />
        ))}
      </ol>
    </section>
  );
}
