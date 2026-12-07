// AI-use reports (GET /reports/ai-use/{id}, GET /reports/ai-use/{id}.pdf).
//
// Shape (ai-ta-backend/reports/ai_use/routes.py): { id, chat_id, created_at,
// style, length, markdown, jsonld, model_fingerprint, tool_calls,
// prompt_hashes }. The viewer lists "Prompts log" anchors found as
// `(#turn-N)` links in the Markdown and warns when jsonld.evidence.truncated.
//
// Ids: r-good (long report), r-truncated, r-nomd (no markdown),
// anything else -> 404 {"detail": "Report not found"}.

const r = String.raw;

const GOOD_MD = r`# AI-use report — Calculus II

**Student:** maya@hoot.test
**Chat:** chat-thirty-turns · 15 questions · 2 h 14 min

## Summary

Hoot was used as a study aid for integration by parts and series convergence. Every answer was grounded in the course materials; two questions were refused as out of scope.

## How the assistant was used

| Purpose | Turns | Share |
|---|---|---|
| Explanation of a method | 7 | 47% |
| Checking a worked step | 4 | 27% |
| Finding a source | 2 | 13% |
| Refused (out of scope) | 2 | 13% |

## Prompts log

1. [How do I test an alternating series for convergence?](#turn-1) — explanation, 2 citations.
2. [What is an improper integral?](#turn-3) — definition, 1 citation.
3. [Derive the integration by parts formula and use it on x^2 e^x](#turn-5) — derivation with
   $\int u\,dv = uv - \int v\,du$ and the final $\int x^2 e^x\,dx = e^x(x^2 - 2x + 2) + C$.
4. [Compare the ratio test and the root test](#turn-7) — table comparison.
5. [Show me the trapezoidal rule as code](#turn-9) — code sample, $T_4 = 2.75$.
6. [What's the capital of France?](#turn-21) — refused: *This question is not relevant to the course scope.*

## Academic-integrity notes

- No answer to a graded assignment was requested or produced.
- The student asked Hoot to **check** their own work twice rather than produce it.
- Budget note from the syllabus: tutoring hours cost the department about $40 per hour; Hoot sessions are free.

> Generated automatically. Review before submitting with coursework.
`;

export const AI_USE_REPORTS = {
  "r-good": {
    id: "r-good",
    chat_id: "chat-thirty-turns",
    created_at: "2026-12-05T18:42:11.000Z",
    style: "academic",
    length: "long",
    markdown: GOOD_MD,
    jsonld: {
      "@context": "https://schema.org",
      "@type": "Report",
      evidence: { truncated: false, turns: 30 },
    },
    model_fingerprint: "mock-tutor-1, mock-reporter-1",
    tool_calls: [{ name: "retrieve", count: 13 }],
    prompt_hashes: ["9f2c41a", "b7e00d3", "44ac1e9"],
  },
  "r-truncated": {
    id: "r-truncated",
    chat_id: "chat-thirty-turns",
    created_at: "2026-12-04T09:10:00.000Z",
    style: "brief",
    length: "short",
    markdown: "# AI-use report\n\nOnly the most recent 20 turns were available.\n\n- [Integration by parts](#turn-2)\n- [Ratio test](#turn-4)\n",
    jsonld: { evidence: { truncated: true, turns: 20 } },
    model_fingerprint: "mock-reporter-1",
    tool_calls: [],
    prompt_hashes: [],
  },
  "r-nomd": {
    id: "r-nomd",
    chat_id: "chat-two-turn",
    created_at: "2026-12-01T12:00:00.000Z",
    style: "brief",
    length: "short",
    markdown: "",
    jsonld: null,
    model_fingerprint: "",
    tool_calls: [],
    prompt_hashes: [],
  },
};

/** A one-page, valid PDF ("Hoot mock PDF"), for report export and citations. */
export function samplePdf(title = "Hoot mock PDF") {
  const text = String(title).replace(/[()\\]/g, "");
  const stream = `BT /F1 24 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((obj, i) => {
    offsets.push(body.length);
    body += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) body += `${String(off).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}
