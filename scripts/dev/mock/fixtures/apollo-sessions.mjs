// Seeded Apollo sessions, Apollo's reply bank and the Ask Hoot aside copy.
//
// Session snapshot (GET /apollo/sessions/{id}, apollo/handlers/lifecycle.py):
//   { session_id, user_id, search_space_id, concept_id, status, phase,
//     problem, kg, ask_hoot_available, messages: [{role, content,
//     turn_index, intent?, aside?}] }
// Ask Hoot rows are persisted as three messages (apollo/handlers/chat.py):
// the student question, an `apollo` row with intent "reference_aside" whose
// content is the aside text (+ `aside` payload on reload), and the resume line.

import { CIT } from "./citations.mjs";

const r = String.raw;

// ---------------------------------------------------------------------------
// Verbatim backend copy
// ---------------------------------------------------------------------------

/** apollo/handlers/chat_stream.py::_WORKING_MESSAGES / ASK_HOOT_ACCEPTED_MESSAGE */
export const WORKING = {
  accepted: "Got it — Apollo is listening.",
  acceptedHoot: "Got it — Hoot is looking it up…",
  reading: "Apollo is reading what you taught…",
  thinking: "Apollo is thinking it through…",
  grading: "Apollo is grading what you taught…",
};

/** apollo/handlers/chat.py */
export const LINES = {
  autoDone: "Thanks — I have enough to grade what you taught me.",
  affirmedDone: "Okay — grading what you've taught me now.",
  resume: "Okay, so how does that fit into what you were teaching me?",
  resumeOutOfScope: "Okay, let's get back on topic then. What's the next thing you wanted to teach me?",
  askCap:
    "I think I've looked enough things up for this session — let's keep teaching so I can really learn it. What were you saying?",
  askApology: "Hmm, I couldn't look that up right now. Let's keep going — what were you saying?",
  askEmpty: "Type your question above first, then click Ask.",
  outOfScopeAside: "That's outside what's covered in this course's materials.",
};

/** apollo/handlers/intent.py::confirmation_prompt_for */
export const INTENT_PROMPTS = {
  done: "It sounds like you're done teaching me — should I try to use what you've taught me to grade myself?",
  restart: "It sounds like you want to start over — should I throw away what you've taught me so far?",
  next: "It sounds like you'd like a different problem — should we move on?",
  return_to_hoot: "It sounds like you want to head back to your main tutor — should I close this out?",
  help: "It sounds like you're asking about how this works rather than teaching me — would a quick explanation help?",
};

export const ASK_HOOT_CAP = 3;

// ---------------------------------------------------------------------------
// Apollo's replies (a curious learner). Production replies are
// whitespace-collapsed to one paragraph; some carry LaTeX, most are plain or
// ASCII pseudo-math, which is what the real model writes.
// ---------------------------------------------------------------------------

export const APOLLO_REPLIES = [
  "Okay, so we're splitting the integrand into two pieces. How do you decide which piece is u and which is dv?",
  r`So if $u = x$ then $du = dx$, and if $dv = e^x\,dx$ then $v = e^x$. What do I do with those four things now?`,
  "Wait — the formula has a minus sign in it. Where does that minus sign come from, and does it ever flip?",
  "I think I follow: integral u dv = uv - integral v du. So the leftover integral is integral e^x dx, which I already know is e^x. Is that why we picked u = x?",
  r`Hmm, I got $x e^x - e^x$. Do I still need the $+ C$ at the end, even though we never wrote it in the middle?`,
  "How would I check that answer without redoing the whole thing?",
  "What would happen if I picked u = e^x instead? Would it still work, just more slowly?",
  "Is there a rule of thumb for which kinds of functions should be u? I keep second-guessing myself.",
];

/** `/long` — a deliberately long, math-heavy reply. */
export const APOLLO_LONG_REPLY = r`Let me try to say the whole thing back to you so you can tell me where I go wrong. We start from the product rule, $\frac{d}{dx}\big[u v\big] = u'v + uv'$, and integrate both sides to get $uv = \int u'v\,dx + \int uv'\,dx$, which rearranges to $\int u\,dv = uv - \int v\,du$. For $\int x^2 e^x\,dx$ I'd take $u = x^2$ and $dv = e^x\,dx$, so $du = 2x\,dx$ and $v = e^x$, giving $x^2 e^x - 2\int x e^x\,dx$. Then I do it again with $u = x$: $\int x e^x\,dx = x e^x - e^x$. Putting it together, $$\int x^2 e^x\,dx = x^2 e^x - 2\left(x e^x - e^x\right) + C = e^x\left(x^2 - 2x + 2\right) + C.$$ And to check, $\frac{d}{dx}\left[e^x(x^2 - 2x + 2)\right] = e^x(x^2 - 2x + 2) + e^x(2x - 2) = x^2 e^x$, which matches. Did I get the sign in the middle right, and is it true that each pass lowers the power of x by one?`;

/** Hoot's aside answer (in scope). */
export const ASIDE_IN_SCOPE = {
  text: r`Integration by parts comes from the product rule: $\int u\,dv = uv - \int v\,du$. Choose $u$ so that $du$ is simpler than $u$ — the LIATE order (Logarithmic, Inverse trig, Algebraic, Trig, Exponential) is a good default [Calculus Volume 2, p. 261]. The Week 3 slides work $\int x e^x\,dx$ as the first example [Week_3_Slides, Week 3, p. 4].`,
  citations: [CIT.calcText261, CIT.week3Slides],
  in_scope: true,
};

export const ASIDE_OUT_OF_SCOPE = { text: LINES.outOfScopeAside, citations: [], in_scope: false };

// ---------------------------------------------------------------------------
// Seeded transcripts
// ---------------------------------------------------------------------------

const s = (content) => ({ role: "student", content });
const a = (content) => ({ role: "apollo", content });
const aside = (payload, withPayload = true) => ({
  role: "apollo",
  content: payload.text,
  intent: "reference_aside",
  ...(withPayload ? { aside: payload } : {}),
});

const LONG_TRANSCRIPT = [
  s("We're evaluating integral x e^x dx using integration by parts."),
  a(APOLLO_REPLIES[0]),
  s("Use LIATE: x is algebraic and e^x is exponential, so u = x and dv = e^x dx."),
  a(APOLLO_REPLIES[1]),
  s(r`Now plug into $\int u\,dv = uv - \int v\,du$. That gives $x e^x - \int e^x\,dx$.`),
  a(APOLLO_REPLIES[2]),
  s("The minus comes from moving one side of the product rule over: (uv)' = u'v + uv', integrate, then subtract."),
  a(APOLLO_REPLIES[3]),
  s("What exactly is the integration by parts formula?"),
  aside(ASIDE_IN_SCOPE),
  a(LINES.resume),
  s("Right, so the leftover integral is just e^x, which is why picking u = x made it simpler."),
  a(APOLLO_REPLIES[4]),
  s("Yes, always + C for an indefinite integral. So F = x e^x − e^x + C = (x − 1)e^x + C."),
  a(APOLLO_REPLIES[5]),
  s("Differentiate: d/dx[(x − 1)e^x] = e^x + (x − 1)e^x = x e^x ✓"),
  a(APOLLO_LONG_REPLY),
  s(r`Yes! Each pass lowers the power by one, so $\int x^n e^x\,dx$ needs $n$ passes.`),
  a(APOLLO_REPLIES[6]),
  s("If u = e^x then v = x²/2 and the new integral is ∫ x²/2 · e^x dx — that's worse, the power went up."),
  a(APOLLO_REPLIES[7]),
  s("Where in the slides is LIATE?"),
  // Persisted before aside metadata existed: intent but no payload.
  aside(ASIDE_IN_SCOPE, false),
  a(LINES.resume),
  s("LIATE: logs, inverse trig, algebraic, trig, exponential. Earlier in the list = better u."),
  a("That makes sense. So for x cos x I'd pick u = x again, because algebraic comes before trig?"),
];

const CAPPED_TRANSCRIPT = [
  s("We need the pressure where the pipe narrows: P1 = 150 000 Pa, A1 = 0.02 m², v1 = 1.5 m/s, A2 = 0.005 m²."),
  a("Okay. What do I do first with the two areas?"),
  s("Ask Hoot: what does continuity say?"),
  aside({
    text: r`For incompressible flow the volume flow rate is constant: $A_1 v_1 = A_2 v_2$ [Young et al. 2020, p. 112].`,
    citations: [CIT.fluidsText],
    in_scope: true,
  }),
  a(LINES.resume),
  s("So v2 = A1 v1 / A2 = 0.02 · 1.5 / 0.005 = 6 m/s."),
  a("And then Bernoulli? How does the height change come in?"),
  s("What's the weather in Paris?"),
  aside(ASIDE_OUT_OF_SCOPE),
  a(LINES.resumeOutOfScope),
  s("Is ρ g h measured from the pipe centre?"),
  aside({
    text: r`Yes — $h$ is the elevation of the streamline, usually the pipe centreline [L05_Bernoulli_and_continuity, Week 5, p. 9].`,
    citations: [CIT.fluidsSlides],
    in_scope: true,
  }),
  a(LINES.resume),
  s("P1 + ½ρv1² + ρgh1 = P2 + ½ρv2² + ρgh2, so P2 = P1 + ½ρ(v1² − v2²) + ρg(h1 − h2)."),
  a("So the faster section has lower pressure? That feels backwards to me — why?"),
];

const SHORT_TRANSCRIPT = [
  s("We're evaluating integral x e^x dx. Let u = x and dv = e^x dx."),
  a(APOLLO_REPLIES[1]),
  s("Then it's x e^x minus the integral of e^x dx, which is (x − 1)e^x + C."),
  a(APOLLO_REPLIES[5]),
];

/**
 * Seed definitions. `reveal` = how many teaching steps are already in the KG;
 * `covered` = how many graded topics are already addressed.
 */
export const SEEDED_SESSIONS = [
  { id: 9001, classId: 101, problemId: "ibp_x_e_x", messages: [], reveal: 0, covered: 0 },
  {
    id: 9002,
    classId: 101,
    problemId: "ibp_x_e_x",
    messages: LONG_TRANSCRIPT,
    reveal: 99,
    covered: 3,
    showcase: true,
  },
  {
    id: 9003,
    classId: 102,
    problemId: "bernoulli_full_find_p2",
    messages: CAPPED_TRANSCRIPT,
    reveal: 5,
    covered: 2,
  },
  { id: 9004, classId: 101, problemId: "ibp_x_e_x", messages: SHORT_TRANSCRIPT, reveal: 4, covered: 2, status: "ended" },
  { id: 9005, classId: 101, problemId: null, messages: [], reveal: 0, covered: 0 },
  { id: 9006, classId: 101, problemId: "taylor_maclaurin_e_x", messages: [], reveal: 0, covered: 0, askHoot: false },
  { id: 9007, classId: 103, problemId: "gdp_growth_rate_latex", messages: [], reveal: 0, covered: 0 },
  { id: 9008, classId: 101, problemId: "alternating_remainder_bound_find_N", messages: [], reveal: 0, covered: 0 },
  { id: 9009, classId: 102, problemId: "bernoulli_venturi_latex", messages: [], reveal: 0, covered: 0 },
  // Done on 9010-9019 always returns one report profile.
  ...[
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
  ].map((profile, i) => ({
    id: 9010 + i,
    classId: 101,
    problemId: "ibp_x_e_x",
    messages: SHORT_TRANSCRIPT,
    reveal: 6,
    covered: profile === "advanced" || profile === "levelup" ? 5 : 2,
    doneProfile: profile,
  })),
  // Loads after 4 s.
  { id: 9500, classId: 101, problemId: "ibp_x_e_x", messages: SHORT_TRANSCRIPT, reveal: 4, covered: 1, loadDelayMs: 4000 },
];

/** Ids that answer an error instead of a session. */
export const SESSION_ERRORS = {
  9403: { status: 403, body: { detail: "Forbidden for this course" } },
  9404: { status: 404, body: { detail: "Session not found" } },
};
