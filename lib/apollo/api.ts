// Typed client for Apollo's /api/apollo/* proxy routes.
// Every function either resolves with data or throws ApolloApiError whose
// `errorCode` matches the backend's `error_code` field. UI components
// render each code explicitly (NO FALLBACKS).

import { authHeaders, loadStoredSession } from "@/app/lib/auth";
import type { CitationMeta } from "@/components/CitationChip";
import type { StageErrorCode } from "./stageErrors";
import type {
  ApolloStage,
  ExamReport,
  ExamSnapshot,
  PracticeView,
  StageClosed,
  StagePicker,
  StageRecap,
} from "./stages";

export type ApolloErrorCode =
  | "parser_could_not_extract"
  | "filter_rejected"
  | "malformed_equation"
  | "no_matching_concept"
  | "pool_exhausted"
  | "session_frozen"
  | "coverage_grading_failed"
  | "problem_not_found"
  | "grading_in_progress"
  | StageErrorCode
  | "unknown";

export class ApolloApiError extends Error {
  errorCode: ApolloErrorCode;
  status: number;
  extra: Record<string, unknown>;
  constructor(message: string, errorCode: ApolloErrorCode, status: number, extra: Record<string, unknown> = {}) {
    super(message);
    this.errorCode = errorCode;
    this.status = status;
    this.extra = extra;
  }
}

export interface ApolloProblem {
  id: string;
  concept_id: string;
  difficulty: string;
  problem_text: string;
  given_values: Record<string, number>;
  target_unknown: string;
}

export interface ApolloSessionState {
  session_id: number;
  user_id: string;
  search_space_id: number;
  concept_cluster_id: string;
  status: "active" | "paused" | "ended";
  phase: "INIT" | "TEACHING" | "PROBLEM_REVEAL" | "SOLVING" | "REPORT" | "BETWEEN";
  problem: ApolloProblem | null;
  // Server-authoritative Ask Hoot visibility (INTERACTION4 + concept
  // allowlist, computed by the backend aside gate). Optional so an older
  // backend payload without the field reads as hidden.
  ask_hoot_available?: boolean;
  // P2.2 rehydration (2026-08-07): the same graded-topic counts the chat
  // response carries, so a reload / resume mid-attempt restores the coverage
  // meter and the Done guard instead of dropping both until the next turn.
  // Optional and read through the same `readGradedCoverage` acceptance rules —
  // a backend that only serves them on the chat response is fine, the meter
  // just stays hidden until the student's next turn.
  graded_topic_total?: number;
  open_graded_topics?: number;
  // `intent` tags a stored turn's kind on reload; INTERACTION4 reference
  // asides come back as `intent: "reference_aside"` apollo-role turns with
  // an `aside` payload rebuilt from the stored row metadata, so the reloaded
  // card keeps its citation chips. Aside rows persisted before the backend
  // stored that metadata carry the intent but no `aside` — the card still
  // renders, just without the citation strip a live turn has.
  messages: Array<{
    role: string;
    content: string;
    turn_index: number;
    intent?: string;
    aside?: ChatAside;
    // Sent for stage sessions only, as are the fields after `messages`.
    id?: number;
    citations?: CitationMeta[];
    step?: number;
    action?: "open" | "answer" | "hint" | "more_help";
  }>;
  concept_id?: number | null;
  stage?: ApolloStage;
  closed?: StageClosed;
  practice?: PracticeView;
  recap?: StageRecap;
  exam?: ExamSnapshot;
  report?: ExamReport;
}

export interface CoveredTopic {
  node_id: string;
  display_name: string;
}

// INTERACTION4: a cited reference-question aside, rendered as a distinct
// card between the student's question and the persona's resume line — same
// citation shape as Hoot's /ask flow (`CitationMeta`), reused rather than
// redefined. `in_scope: false` still renders as an aside (the text itself is
// the polite "outside this course" refusal).
export interface ChatAside {
  text: string;
  citations: CitationMeta[];
  in_scope: boolean;
}

export interface ChatResponse {
  apollo_reply: string;
  // Current covered-node snapshot from the active reference-driven Q&A path.
  // The chat compares node IDs across turns and celebrates only new coverage.
  covered_topics?: CoveredTopic[];
  // P2.2 pre-Done coverage meter (2026-08-07). `graded_topic_total` = graded
  // nodes in the reference graph; `open_graded_topics` = graded nodes the
  // tally has not marked understood yet. Both optional: a backend without
  // them leaves the meter hidden and the Done button unguarded (fail closed,
  // same convention as `ask_hoot_available`).
  graded_topic_total?: number;
  open_graded_topics?: number;
  // Item #5: when the chat handler classifies a non-teaching intent
  // above the confidence threshold, it stashes a pending intent and
  // replies with a confirmation prompt. The student's next turn either
  // affirms (executes the intent) or falls through to teaching.
  intent_pending?: {
    intent: "done" | "restart" | "next" | "return_to_hoot" | "help" | "off_topic";
    confidence: number;
  };
  // When a pending `done` is affirmed, the handler dispatches handle_done
  // inline and returns the result here so the UI can switch to the report
  // view without a second round-trip. `reference_question` (INTERACTION4)
  // fires alongside `message_kind`/`aside` below, on the same response.
  intent_executed?:
    | { intent: "done"; result: DoneResponse }
    | { intent: "reference_question"; aside_count: number };
  // Discriminator for the reference-aside path; absent on normal teaching
  // turns. Present ⇒ `aside` is present.
  message_kind?: "reference_aside";
  aside?: ChatAside;
}

export interface RubricAxis {
  score: number;
  letter: string;
  present?: boolean;
}

export interface Rubric {
  // `band` (study-prep spec §A.2, 2026-08-18) is the student-facing grade
  // token; `letter` stays on the wire for backward compat, teacher surfaces
  // and the research corpus, and is never rendered to a student. Optional so
  // a pre-band backend/cached payload still type-checks — `resolveBand` in
  // `lib/apollo/bands.ts` handles the fallback.
  overall: { score: number; letter: string; band?: string | null };
  procedure: RubricAxis;
  justification: RubricAxis;
  simplification: RubricAxis;
}

export interface ProgressEnvelope {
  xp_earned: number;
  xp_before: number;
  xp_after: number;
  level_before: number;
  level_after: number;
  level_up: boolean;
  title_after: string;
  // Percent (0-100) of the way through the current tier.
  level_progress_pct: number;
  // XP remaining to reach the next tier; null when at max level.
  xp_to_next_level: number | null;
}

// Apollo topic-based grading (2026-07-10 design spec §2-3). Serialized
// `TopicCredit[]` attached to the Done payload only when the backend's
// `APOLLO_TOPIC_SCORE_SERVED` flag is on; absent on older/flag-off backends,
// in which case the UI falls back to the legacy three-axis rubric.
export interface TopicMisconception {
  canonical_key: string;
  resolved: boolean;
  // Fraction of the 0.30 dock clamp this finding consumed (e.g. 0.05), not
  // a raw point value — the UI renders it as points out of 100.
  dock_points: number;
  // Verbatim student quote the finding is grounded in; null when the
  // detector produced no span (the backend serves null, not undefined).
  evidence_span: string | null;
}

export interface TopicCredit {
  canonical_key: string;
  display_name?: string | null;
  // `unprobed` (P1.2b, 2026-08-07): a graded node Apollo never asked about
  // this attempt. The backend gives it weight 0 and leaves it out of the
  // denominator, so the row renders as "not counted" rather than a zero.
  status: "covered" | "partial" | "missing" | "unprobed";
  credit: number;
  weight: number;
  // Verbatim gated student quote for this topic (scorecard PR1, backend PR
  // #200); null when no evidence span was gated. Absent on backends
  // predating PR #200 — treat as null.
  evidence_span?: string | null;
  // P2.3 / decision D2 (2026-08-07): the reference statement for this graded
  // node, served ONLY when the topic scored credit < 0.6 — never the full
  // worked solution, never before grading. null/absent ⇒ render nothing.
  reference_text?: string | null;
  misconceptions: TopicMisconception[];
}

// Structured per-topic feedback (scorecard PR1, backend PR #200). Served as
// `student_response["feedback"]` only when the topic score computed AND the
// diagnostic LLM call/parse succeeded — absent whenever either soft-fails,
// even though `topics` is present. Never assume `feedback` implies `topics`
// is non-empty, but the reverse (feedback present ⇒ topics present) holds.
// INTERACTION3: pointers back to the course material each weak-topic note
// drew on. Optional, max 3 entries. `lib/apollo/reviewPointer.ts` maps one to
// a citation chip.
export interface TopicReviewPointer {
  doc_id: string | number;
  label: string;
  page: number | null;
  // app.uploads.id when the pointer's source PDF is in storage — feeds the
  // citation chip's file link (GET /materials/file-url). Absent/null on
  // older backends and pre-storage ingestion paths.
  upload_id?: number | null;
  // Web-textbook section (no page, no PDF): its own link, its printed number
  // ("8.2") and the stored passages the note drew on. `doc_id` is then the
  // document the section view opens. For every other source the backend sends
  // null, null and []; older backends omit all three.
  source_url?: string | null;
  section?: string | null;
  chunk_ids?: number[] | null;
}

export interface TopicFeedbackItem {
  canonical_key: string;
  note: string;
  // Verbatim gated student quote backing this note; null when the model
  // didn't cite one or its citation failed the verbatim gate.
  quote: string | null;
  review?: TopicReviewPointer[];
}

export interface DoneFeedback {
  headline: string;
  topic_feedback: TopicFeedbackItem[];
  // Deterministic, code-generated recap lines (misconception/negotiation
  // summaries) — never model output.
  recap: string[];
  next_step: string;
}

export interface DoneResponse {
  rubric: Rubric;
  diagnostic_narrative: string;
  coverage: {
    per_step: Record<string, string>;
    procedure_scores: Record<string, number>;
    // Item #10: optional per-ref confidence; absent on older backends.
    confidences?: Record<string, number>;
  };
  // Item #9: structured progress envelope is the source of truth for
  // level / threshold display. Frontend renders these fields directly
  // — no formula duplication.
  progress?: ProgressEnvelope;
  // Flat fields (kept during the FE migration window so older clients
  // still render). Prefer `progress.*` going forward.
  xp_earned?: number;
  xp_before?: number;
  xp_after?: number;
  level_before?: number;
  level_after?: number;
  level_up?: boolean;
  // Present only when the backend serves the topic-based score (design
  // spec §3, flag-gated). Non-empty ⇒ UI renders the topic checklist
  // instead of the three axis rows.
  topics?: TopicCredit[];
  // Structured feedback block (scorecard PR2). See `DoneFeedback` — served
  // only alongside a non-empty `topics`, and only on LLM/parse success.
  feedback?: DoneFeedback;
  // The student's final number was wrong, and where; it never affects the grade.
  number_note?: string;
}

export interface StudentProgress {
  user_id: string;
  xp_total: number;
  level: number;
  title: string;
  next_tier_threshold: number | null;
}

// The one place a backend error body becomes an ApolloApiError. Exported
// because the streaming turn transport (`chatStream.ts`) receives the SAME
// body shape *in-band* (an SSE `error` frame carries the status the blocking
// route would have returned plus that route's exact error JSON), and must not
// grow a second, drifting copy of this mapping.
export function apolloErrorFromBody(
  body: Record<string, unknown>,
  status: number,
  statusText = "",
): ApolloApiError {
  const code = (body["error_code"] as ApolloErrorCode) ?? "unknown";
  const message = (body["message"] as string) ?? `${status} ${statusText}`.trim();
  return new ApolloApiError(message, code, status, body);
}

async function _handle(res: Response): Promise<unknown> {
  if (res.ok) return res.json();
  throw apolloErrorFromBody(await readErrorBody(res), res.status, res.statusText);
}

// A non-2xx body that isn't JSON (a proxy 500, an HTML error page) reads as an
// empty body — the caller still gets a typed error with the HTTP status.
export async function readErrorBody(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function startSessionFromHoot(
  searchSpaceId: number,
  hootTranscript: string,
): Promise<{ session_id: number; problem: ApolloProblem }> {
  const res = await fetch("/api/apollo/sessions/from_hoot", {
    method: "POST",
    headers: apolloHeaders(true),
    body: JSON.stringify({ search_space_id: searchSpaceId, hoot_transcript: hootTranscript }),
  });
  return (await _handle(res)) as { session_id: number; problem: ApolloProblem };
}

export async function getSessionState(sessionId: number): Promise<ApolloSessionState> {
  const res = await fetch(`/api/apollo/sessions/${sessionId}`, {
    headers: apolloHeaders(),
  });
  return (await _handle(res)) as ApolloSessionState;
}

// `askHoot` tags the utterance as a reference question (INTERACTION4's
// "Ask Hoot" button) rather than a normal teaching turn — the backend
// treats it as the reference question and, when allowed, responds with
// `message_kind: "reference_aside"`. Omitted entirely on normal teaching
// submits so the request body is unchanged for that path.
export async function sendChat(
  sessionId: number,
  message: string,
  askHoot?: boolean,
): Promise<ChatResponse> {
  const res = await fetch(`/api/apollo/sessions/${sessionId}/chat`, {
    method: "POST",
    headers: apolloHeaders(true),
    body: JSON.stringify({ message, ...(askHoot ? { ask_hoot: true } : {}) }),
  });
  return (await _handle(res)) as ChatResponse;
}

export async function finishTeaching(sessionId: number): Promise<DoneResponse> {
  const res = await fetch(`/api/apollo/sessions/${sessionId}/done`, {
    method: "POST",
    headers: apolloHeaders(),
  });
  return (await _handle(res)) as DoneResponse;
}

export async function retryProblem(
  sessionId: number,
): Promise<{ ok: boolean; attempt_id: number | null }> {
  const res = await fetch(`/api/apollo/sessions/${sessionId}/retry`, {
    method: "POST",
    headers: apolloHeaders(),
  });
  return (await _handle(res)) as { ok: boolean; attempt_id: number | null };
}

export async function endSession(sessionId: number): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/apollo/sessions/${sessionId}/end`, {
    method: "POST",
    headers: apolloHeaders(),
  });
  return (await _handle(res)) as { ok: boolean };
}

// ---------------------------------------------------------------------------
// Standalone entry + browse surface (2026-07-07 e2e baseline)
// ---------------------------------------------------------------------------

// Header helper for the standalone surface. Attaches the stored Supabase
// session's bearer token (the backend requires one on every new endpoint;
// the proxy routes only forward an incoming Authorization header). POST
// calls (pass `true`) also set Content-Type: application/json.
// Exported for `chatStream.ts`, which is the same client split out by file
// size only — every Apollo request must be authenticated the same way.
export function apolloHeaders(withBody = false): Record<string, string> {
  const session = loadStoredSession();
  return authHeaders(session?.access_token, withBody) as Record<string, string>;
}

// The class switcher (ApolloTopBar) reuses Hoot's own /api/my-classes route,
// which is not an /api/apollo/* proxy and doesn't return the {error_code,
// message} shape _handle() expects — so this hand-rolls its own response
// handling instead of going through _handle()/ApolloApiError.
export interface ApolloClassOption {
  id: number;
  name: string;
}

export async function listMyClasses(): Promise<ApolloClassOption[]> {
  const res = await fetch("/api/my-classes", {
    cache: "no-store",
    headers: apolloHeaders(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Failed to load classes (${res.status})`);
  }
  const data = await res.json();
  if (!Array.isArray(data)) return [];
  return data
    .map((row: unknown) => {
      const obj = row as { id?: number | string; name?: string };
      const id = Number(obj.id);
      if (!Number.isFinite(id) || id <= 0) return null;
      return { id, name: String(obj.name || "") };
    })
    .filter((row): row is ApolloClassOption => row !== null);
}

export type ApolloDifficulty = "intro" | "standard" | "hard";

export interface ApolloConceptSummary {
  concept_id: number;
  slug: string;
  display_name: string;
}

export interface ApolloProblemGrade {
  score: number;
  letter: string;
  /** Student-facing proficiency band (spec §A.2). Optional — absent on a
   *  pre-band backend; `resolveBand` falls back to `score`. */
  band?: string | null;
  /** Narrative of the SAME best-grade attempt (what the Done panel served).
   *  Absent on older backends, null when the attempt has no usable narrative
   *  — either way the chip renders without a feedback panel. */
  feedback?: string | null;
}

export interface ApolloProblemSummary {
  id: string;
  difficulty: string;
  problem_text: string;
  attempted: boolean;
  /** Best served overall across the student's graded attempts, else null.
   *  Absent on older backends — treat undefined like null. */
  grade?: ApolloProblemGrade | null;
}

export interface StartSessionResponse {
  session_id: number;
  attempt_id: number;
  problem: ApolloProblem;
  /** Echoed by a course with stages on. */
  stage?: number;
}

export interface ConceptMastery {
  concept_id: number;
  display_name: string;
  mastery_avg: number;
  entity_count: number;
}

export interface RecentAttempt {
  attempt_id: number;
  problem_id: string;
  concept_id: number | null;
  concept_display_name: string | null;
  difficulty: string;
  score: number | null;
  letter: string | null;
  /** Student-facing proficiency band (spec §A.2). Optional — absent on a
   *  pre-band backend; `resolveBand` falls back to `score`. */
  band?: string | null;
  created_at: string;
}

export interface ProgressDetail {
  mastery: ConceptMastery[];
  recent_attempts: RecentAttempt[];
}

export interface StudentProgressDetailed extends StudentProgress {
  detail: ProgressDetail;
}

export async function listConcepts(
  searchSpaceId: number,
): Promise<{ concepts: ApolloConceptSummary[] }> {
  const res = await fetch(`/api/apollo/concepts?search_space_id=${searchSpaceId}`, {
    headers: apolloHeaders(),
  });
  return (await _handle(res)) as { concepts: ApolloConceptSummary[] };
}

export async function listProblems(
  searchSpaceId: number,
  conceptId: number,
  difficulty?: ApolloDifficulty,
): Promise<{ problems: ApolloProblemSummary[]; stages?: StagePicker }> {
  const qs = new URLSearchParams({
    search_space_id: String(searchSpaceId),
    concept_id: String(conceptId),
  });
  if (difficulty) qs.set("difficulty", difficulty);
  const res = await fetch(`/api/apollo/problems?${qs.toString()}`, {
    headers: apolloHeaders(),
  });
  return (await _handle(res)) as { problems: ApolloProblemSummary[]; stages?: StagePicker };
}

export async function startSession(
  searchSpaceId: number,
  conceptId: number,
  difficulty: ApolloDifficulty,
  problemId?: string,
  stage?: ApolloStage,
): Promise<StartSessionResponse> {
  const res = await fetch("/api/apollo/sessions", {
    method: "POST",
    headers: apolloHeaders(true),
    body: JSON.stringify({
      search_space_id: searchSpaceId,
      concept_id: conceptId,
      difficulty,
      ...(problemId ? { problem_id: problemId } : {}),
      ...(stage ? { stage } : {}),
    }),
  });
  const started = (await _handle(res)) as StartSessionResponse;
  // No echo means Teach Apollo (the course may have left the list since the page loaded).
  if (stage && (started.stage ?? 4) !== stage) {
    throw new ApolloApiError("The server started a different stage.", "stage_echo_mismatch", res.status);
  }
  return started;
}

export async function nextProblem(
  sessionId: number,
  difficulty: ApolloDifficulty,
): Promise<StartSessionResponse> {
  const res = await fetch(`/api/apollo/sessions/${sessionId}/next`, {
    method: "POST",
    headers: apolloHeaders(true),
    body: JSON.stringify({ difficulty }),
  });
  return (await _handle(res)) as StartSessionResponse;
}

export async function restartProblem(
  sessionId: number,
): Promise<Record<string, unknown>> {
  const res = await fetch(`/api/apollo/sessions/${sessionId}/restart_problem`, {
    method: "POST",
    headers: apolloHeaders(true),
    body: "{}",
  });
  return (await _handle(res)) as Record<string, unknown>;
}

export async function getStudentProgressDetailed(
  searchSpaceId: number,
): Promise<StudentProgressDetailed> {
  const res = await fetch(`/api/apollo/progress?search_space_id=${searchSpaceId}`, {
    headers: apolloHeaders(),
  });
  return (await _handle(res)) as StudentProgressDetailed;
}
