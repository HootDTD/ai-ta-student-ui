// XP, levels and GET /apollo/progress.
//
// Tiers: 0 / 300 / 800 / 1600 / 3000 XP = Apollo Apprentice / Adept / Scholar /
// Sage / Archon (ai-ta-backend/apollo/overseer/xp.py).
// Response: { user_id, search_space_id, xp_total, level, title,
//   next_tier_threshold, detail: { mastery: [...], recent_attempts: [...] } }
// (apollo/handlers/progress.py; recent_attempts capped at 10).

import { DAY, HOUR, MINUTE } from "../lib/util.mjs";

export const LEVELS = [
  { level: 1, min: 0, title: "Apollo Apprentice" },
  { level: 2, min: 300, title: "Apollo Adept" },
  { level: 3, min: 800, title: "Apollo Scholar" },
  { level: 4, min: 1600, title: "Apollo Sage" },
  { level: 5, min: 3000, title: "Apollo Archon" },
];

export function levelFor(xp) {
  let cur = LEVELS[0];
  for (const l of LEVELS) if (xp >= l.min) cur = l;
  return cur;
}

/** XP that puts a student mid-way through each level (MOCK_LEVEL=1..5). */
export const XP_FOR_LEVEL = { 1: 0, 2: 450, 3: 1150, 4: 2200, 5: 3400 };

/** Starting XP per persona with history. */
export const START_XP = { withHistory: 1150, without: 0 };

const MASTERY = [
  [14, "Integration by Parts", 0.92, 14],
  [20, "u-Substitution", 1.0, 9],
  [11, "Alternating Series", 0.78, 11],
  [12, "Comparison Tests", 0.61, 8],
  [13, "Improper Integrals", 0.5, 7],
  [17, "Ratio and Root Tests", 0.43, 6],
  [16, "Partial Fractions", 0.27, 5],
  [15, "Numerical Integration: Trapezoid and Simpson's Rule", 0.15, 3],
  [19, "Trigonometric Substitution", 0.06, 2],
  [21, "Taylor and Maclaurin Series", 0, 1],
];

function attempts(now) {
  const row = (attempt_id, problem_id, concept_id, name, difficulty, score, letter, band, ago) => ({
    attempt_id,
    problem_id,
    concept_id,
    concept_display_name: name,
    difficulty,
    score,
    letter,
    band,
    created_at: new Date(now - ago).toISOString(),
  });
  return [
    row(7310, "ibp_x_e_x", 14, "Integration by Parts", "intro", 92, "A-", "advanced", 12 * MINUTE),
    row(7309, "ibp_x_squared_e_x", 14, "Integration by Parts", "intro", 63, "C", "intermediate", 3 * HOUR),
    row(7308, "ibp_x_cos_x", 14, "Integration by Parts", "standard", 22, "F", "beginner", 1 * DAY),
    row(7307, "conditional_alternating_harmonic", 11, "Alternating Series", "intro", 95, "A", "advanced", 2 * DAY),
    row(7306, "p_integral_one_over_x_squared", 13, "Improper Integrals", "intro", 51, "D+", "intermediate", 3 * DAY),
    // Ungraded / pre-band rows: render "?" or derive from the score.
    row(7305, "conditional_alternating_one_over_sqrt_n", 11, "Alternating Series", "standard", null, null, null, 4 * DAY),
    row(7304, "direct_comparison_one_over_n_squared_plus_one", 12, "Comparison Tests", "intro", 84.6, "B", null, 6 * DAY),
    // Concept since deleted: display name null ("—").
    row(7303, "legacy_problem_17", null, null, "hard", 40, "F", "beginner", 9 * DAY),
    row(7302, "ibp_x_e_x", 14, "Integration by Parts", "intro", 48, "F", "beginner", 14 * DAY),
    row(7301, "p_integral_one_over_x_diverges", 13, "Improper Integrals", "intro", 70, "C-", "intermediate", 20 * DAY),
  ];
}

/**
 * @param {object} a
 * @param {string} a.userId
 * @param {number} a.classId
 * @param {number} a.xp
 * @param {boolean} a.history  false -> empty mastery and attempts
 * @param {Array}  a.extraAttempts attempts graded during this mock run (newest first)
 */
export function progressResponse({ userId, classId, xp, history, extraAttempts = [] }) {
  const lvl = levelFor(xp);
  const next = LEVELS[lvl.level]?.min ?? null;
  const now = Date.now();
  return {
    user_id: userId,
    search_space_id: classId,
    xp_total: xp,
    level: lvl.level,
    title: lvl.title,
    next_tier_threshold: next,
    detail: {
      mastery: history
        ? MASTERY.map(([concept_id, display_name, mastery_avg, entity_count]) => ({
            concept_id,
            display_name,
            mastery_avg,
            entity_count,
          }))
        : [],
      recent_attempts: [...extraAttempts, ...(history ? attempts(now) : [])].slice(0, 10),
    },
  };
}
