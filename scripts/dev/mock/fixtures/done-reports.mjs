// Done reports (POST /apollo/sessions/{id}/done -> DoneResponse).
//
// Shape: ai-ta-backend/apollo/handlers/done.py (response assembly) and
// apollo/overseer/topic_score_serialize.py (TopicCredit). Feedback tone
// follows apollo/overseer/topic_narrative.py: second person, specific, short.
//
// Profiles (pick one with the "/band <profile>" magic word, MOCK_DONE, or
// /__mock/set?done=<profile>):
//   advanced          score 92, every topic covered, recap empty
//   intermediate      score 63, covered + partial + missing + unprobed,
//                     one resolved and one unresolved misconception, review chips
//   intermediate-low  score 51 (same band, same tint as 63)
//   beginner          score 22, mostly missing
//   nofeedback        topics present, `feedback` absent
//   legacy            no topics, long Markdown diagnostic_narrative
//   preband           overall {score: 84.6, letter: "B"} with no band
//   noband            overall {score: null, letter: "", band: null}
//   levelup           advanced + progress.level_up true
//   longlabels        70-character display_name and a null display_name
//   wrongnumber       intermediate + number_note (the final number was wrong)

import { levelFor, LEVELS } from "./progress.mjs";

const r = String.raw;

export const DONE_PROFILES = [
  "advanced",
  "intermediate",
  "intermediate-low",
  "beginner",
  "nofeedback",
  "legacy",
  "preband",
  "noband",
  "levelup",
  "longlabels",
  "wrongnumber",
];

const OVERALL = {
  advanced: { score: 92, letter: "A-", band: "advanced" },
  intermediate: { score: 63, letter: "C", band: "intermediate" },
  "intermediate-low": { score: 51, letter: "D+", band: "intermediate" },
  beginner: { score: 22, letter: "F", band: "beginner" },
};

const XP_EARNED = { advanced: 140, intermediate: 90, "intermediate-low": 70, beginner: 30 };

/** Map a profile to the base band it borrows topics/feedback from. */
function baseBand(profile) {
  if (profile in OVERALL) return profile;
  if (profile === "beginner") return "beginner";
  return profile === "levelup" ? "advanced" : "intermediate";
}

function statusesFor(band, n) {
  const plans = {
    advanced: ["covered", "covered", "covered", "covered", "covered"],
    intermediate: ["covered", "partial", "missing", "unprobed", "unprobed"],
    "intermediate-low": ["covered", "partial", "missing", "missing", "unprobed"],
    beginner: ["missing", "missing", "partial", "missing", "unprobed"],
  };
  return plans[band].slice(0, n);
}

const CREDIT = { covered: 1, partial: 0.5, missing: 0, unprobed: 0 };

const QUOTES = [
  r`I'd let $u = x$ because it gets simpler when I differentiate, and $dv = e^x\,dx$.`,
  "then it's x e^x minus the integral of e^x dx",
  r`so the answer is $(x-1)e^x + C$ — check: $\frac{d}{dx}\big[(x-1)e^x\big] = x e^x$ ✓`,
  "the sign flips because of the minus in uv − ∫ v du",
];

const NOTES = {
  covered: [
    r`You named both parts and why: $u = x$ shrinks under differentiation while $dv = e^x\,dx$ integrates cleanly.`,
    r`You applied $\int u\,dv = uv - \int v\,du$ in one clean line and kept the minus sign.`,
    "You checked the result by differentiating, which is the fastest way to catch a slip.",
  ],
  partial: [
    r`You set up the formula but skipped why the leftover integral $\int e^x\,dx$ is simpler than the original.`,
  ],
  missing: [
    "Apollo never heard how you chose u and dv, so it could not follow the setup.",
    "The final simplification to a factored form never came up.",
  ],
  unprobed: ["This did not come up in the conversation."],
};

function topicCredits(topics, band, profile) {
  const statuses = statusesFor(band, topics.length);
  return topics.map((t, i) => {
    const status = statuses[i] ?? "unprobed";
    const credit = {
      canonical_key: t.canonical_key,
      display_name: t.display_name,
      credit: CREDIT[status],
      status,
      weight: Math.round((1 / topics.length) * 1000) / 1000,
      evidence_span: status === "covered" || status === "partial" ? QUOTES[i % QUOTES.length] : null,
      hoot_assisted: i === 1 && status !== "missing",
      reference_text: status === "missing" || status === "partial" ? t.reference_text : null,
      misconceptions: [],
    };
    if (band !== "advanced" && i === 1) {
      credit.misconceptions.push({
        canonical_key: "misc.sign_dropped_in_second_pass",
        resolved: true,
        dock_points: 0,
        evidence_span: r`at first I wrote $+\int v\,du$ but the formula has a minus`,
      });
    }
    if (band !== "advanced" && i === 2) {
      credit.misconceptions.push({
        canonical_key: "misc.dv_is_always_the_exponential",
        resolved: false,
        dock_points: 4,
        evidence_span: "e^x is always dv no matter what",
      });
    }
    if (profile === "longlabels") {
      if (i === 0) credit.display_name = "Choosing u and dv by LIATE so that the leftover integral gets simpler";
      if (i === 1) credit.display_name = null;
    }
    return credit;
  });
}

function feedbackFor(credits, band) {
  const headline = {
    advanced: r`You taught Apollo the whole method, from choosing $u$ to checking the answer.`,
    intermediate: r`Solid setup — the part that slipped was the sign in $uv - \int v\,du$.`,
    "intermediate-low": "You got Apollo started, but the middle of the method was thin.",
    beginner: "Apollo couldn't follow the method yet — start by naming u and dv and why.",
  }[band];
  const topic_feedback = credits.map((c, i) => {
    const notes = NOTES[c.status];
    const item = {
      canonical_key: c.canonical_key,
      note: notes[i % notes.length],
      quote: c.evidence_span,
    };
    if (c.status === "missing" || c.status === "partial") {
      item.review =
        i % 2 === 0
          ? [
              { doc_id: 12, label: "Calculus Volume 2", page: 261, upload_id: 501 },
              { doc_id: 13, label: "Week_3_Slides", page: null, upload_id: null },
            ]
          : [{ doc_id: 14, label: "Lecture 7 notes", page: 3, upload_id: 503 }];
    }
    return item;
  });
  const recap =
    band === "advanced"
      ? []
      : [
          "During the conversation, you and Apollo navigated through 2 suspected misconceptions; you resolved 1 of them.",
          "You used Ask Hoot once to look up the parts formula.",
        ];
  const next_step = {
    advanced: r`Try a harder one: $\int x^2 e^x\,dx$ needs two passes of the same idea.`,
    intermediate: r`Redo the second pass of $\int x^2 e^x\,dx$ out loud, saying why the minus sign carries through.`,
    "intermediate-low": "Before the next attempt, say which factor is u and why in your first message.",
    beginner: "Re-read the LIATE rule in the Week 3 slides, then teach the first step only.",
  }[band];
  return { headline, topic_feedback, recap, next_step };
}

const LEGACY_NARRATIVE = r`## How the teaching went

You opened by naming the method, which helped Apollo know where you were going. The setup was right:

$$\int x e^x\,dx = x e^x - \int e^x\,dx$$

**What was missing**

1. Why $u = x$ and not $u = e^x$ — Apollo had to guess.
2. The check: differentiate $(x-1)e^x$ and you get $x e^x$ back.

> Tip: when the integrand is a polynomial times an exponential, the polynomial is almost always $u$.

The leftover integral was simpler, as it should be, and the final answer $F = (x - 1)e^x + C$ was correct.`;

export function progressEnvelope(xpBefore, xpEarned, forceLevelUp) {
  let before = xpBefore;
  if (forceLevelUp) {
    // Put the student just under the next tier so this grade crosses it.
    const lvl = levelFor(before);
    const next = LEVELS[lvl.level]?.min;
    if (next != null) before = Math.max(0, next - Math.floor(xpEarned / 2));
  }
  const after = before + xpEarned;
  const lb = levelFor(before);
  const la = levelFor(after);
  const nextMin = LEVELS[la.level]?.min ?? null;
  const span = nextMin == null ? null : nextMin - la.min;
  return {
    xp_earned: xpEarned,
    xp_before: before,
    xp_after: after,
    level_before: lb.level,
    level_after: la.level,
    level_up: la.level > lb.level,
    title_after: la.title,
    level_progress_pct: span == null ? 100 : Math.round(((after - la.min) / span) * 100),
    xp_to_next_level: nextMin == null ? null : nextMin - after,
  };
}

/**
 * Build a DoneResponse.
 * @param {object} args
 * @param {string} args.profile   one of DONE_PROFILES
 * @param {Array}  args.topics    from kg.mjs topicsFor()
 * @param {number} args.xpBefore  student XP before this grade
 * @param {Array}  args.transcript [{role, content}]
 */
export function buildDone({ profile, topics, xpBefore, transcript }) {
  const band = baseBand(profile);
  const credits = topicCredits(topics, band, profile);
  const xpEarned = XP_EARNED[band] ?? 60;
  const progress = progressEnvelope(xpBefore, xpEarned, profile === "levelup");

  let overall = { ...OVERALL[band] };
  if (profile === "preband") overall = { score: 84.6, letter: "B" };
  if (profile === "noband") overall = { score: null, letter: "", band: null };

  const axis = (k) => ({
    score: overall.score == null ? 0 : Math.max(0, Math.min(100, Math.round(overall.score + k))),
    letter: overall.letter || "",
  });

  const per_step = {};
  const procedure_scores = {};
  for (const c of credits) {
    per_step[c.canonical_key] = c.status;
    procedure_scores[c.canonical_key] = c.credit;
  }

  const out = {
    rubric: {
      overall,
      procedure: { ...axis(3), present: true },
      justification: axis(-6),
      simplification: axis(-2),
    },
    diagnostic_narrative: profile === "legacy" ? LEGACY_NARRATIVE : "",
    coverage: {
      per_step,
      procedure_scores,
      confidences: Object.fromEntries(credits.map((c) => [c.canonical_key, 0.9])),
    },
    progress,
    ...progress,
    transcript: transcript ?? [],
    scorecard: null,
    grading_provenance: { engine: "mock", model: "mock-grader-1" },
  };
  if (profile !== "legacy") out.topics = credits;
  if (profile !== "legacy" && profile !== "nofeedback") out.feedback = feedbackFor(credits, band);
  if (profile === "wrongnumber") {
    out.number_note =
      'Your final value, P2 = 206 kPa, is not right. The first value that does not match is at the step "Speed at the narrow section", where you wrote v2 = 1 m/s. This check did not change your grade.';
  }
  return out;
}
