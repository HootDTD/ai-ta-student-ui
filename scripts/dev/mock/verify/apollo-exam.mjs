// Apollo stage 5: the Exam's message route and its Done.

const EMPTY_TEXT = "There's nothing to grade yet. Write your explanation first, then submit.";

export async function verifyExam({ mock, api, token, ok, json }) {
  console.log(`\n== apollo exam at ${api}`);
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const set = (query) => fetch(`${mock}/__mock/set?${query}`);
  const get = (path) => json(`${api}${path}`, { headers });
  const post = (path, body = {}) => json(`${api}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  const start = async (stage = 5) =>
    (await post("/apollo/sessions", { search_space_id: 101, concept_id: 14, difficulty: "intro", problem_id: "ibp_x_e_x", stage }))
      .body.session_id;
  const write = (id, message) => post(`/apollo/sessions/${id}/exam/message`, { message });
  const submit = (id) => post(`/apollo/sessions/${id}/done`);
  const snapshot = async (id) => (await get(`/apollo/sessions/${id}`)).body;
  const picker = async () => (await get("/apollo/problems?search_space_id=101&concept_id=14&difficulty=intro")).body.stages;
  const xpTotal = async () => (await get("/apollo/progress?search_space_id=101")).body.xp_total;
  const refused = (r, code) => r.status === 409 && r.body.error_code === code;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const reportOf = ({ rubric, diagnostic_narrative, coverage, topics, feedback, number_note }) => ({
    rubric,
    diagnostic_narrative,
    coverage,
    topics,
    feedback,
    ...(number_note === undefined ? {} : { number_note }),
  });
  const allCounted = (report) =>
    report?.topics?.length > 0 &&
    report.topics.every((t) => t.status !== "unprobed") &&
    Object.values(report.coverage.per_step).every((status) => status !== "unprobed");

  await fetch(`${mock}/__mock/reset`, { method: "POST" });
  await set("stages=1,2,3,4,5&speed=0");

  const id = await start();
  const empty = await submit(id);
  ok(refused(empty, "empty_attempt") && empty.body.message === EMPTY_TEXT, "exam: submit with nothing written");

  const sent = await write(id, "Let u = x and dv = e^x dx.");
  const after = await snapshot(id);
  ok(
    sent.status === 200 &&
      sent.body.received === true &&
      sent.body.message.turn_index === 0 &&
      sent.body.message.content === "Let u = x and dv = e^x dx." &&
      after.messages.length === 1 &&
      after.messages[0].id === sent.body.message.id &&
      after.messages[0].role === "student",
    "exam: a message is received under the snapshot's id, with no Apollo reply",
  );

  ok(refused(await write(id, "   "), "empty_message"), "exam: blank message refused");
  ok(refused(await write(id, "x".repeat(8001)), "message_too_long"), "exam: over 8,000 characters refused");
  ok((await snapshot(id)).messages.length === 1, "exam: refused messages store nothing");
  const teach = await start(4);
  const wrong = await write(teach, "hi");
  ok(refused(wrong, "wrong_stage_route") && (await snapshot(teach)).messages.length === 0, "exam: not stage 5 refused");

  const full = await start();
  for (let i = 0; i < 3; i += 1) await write(full, "x".repeat(8000));
  ok(
    refused(await write(full, "y"), "message_too_long") && (await snapshot(full)).messages.length === 3,
    "exam: over 24,000 characters in total refused",
  );

  const ended = await start();
  await write(ended, "first line");
  await post(`/apollo/sessions/${ended}/end`);
  ok(refused(await write(ended, "more"), "session_closed"), "exam: ended session refuses a message");
  ok(refused(await submit(ended), "session_closed"), "exam: ended session refuses a submit");
  ok((await snapshot(ended)).messages.length === 1, "exam: an ended session stores nothing");

  const gone = await post("/apollo/sessions", {
    search_space_id: 101,
    concept_id: 14,
    difficulty: "intro",
    problem_id: "no_such_problem",
    stage: 5,
  });
  ok(gone.status === 404 && gone.body.error_code === "problem_not_found", "exam: a pulled problem cannot start");

  const graded = await start();
  await write(graded, "u = x, dv = e^x dx, so x e^x - e^x + C.");
  const picker4 = (await picker()).grades["4"];
  const xpBefore = await xpTotal();

  for (const [profile, status, code] of [
    ["fail", 503, "coverage_grading_failed"],
    ["error:kg", 503, "kg_unavailable"],
  ]) {
    await set(`done=${profile}`);
    const failed = await submit(graded);
    const kept = await snapshot(graded);
    ok(
      failed.status === status && failed.body.error_code === code && kept.exam.state === "writing" && kept.messages.length === 1,
      `exam: done=${profile} leaves the attempt writable`,
    );
  }

  // What a refreshed or second tab polls when a grading it only watched fails.
  await set("done=fail&speed=1&grade=2500");
  const failing = submit(graded);
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const watched = await snapshot(graded);
  await failing;
  const fallen = await snapshot(graded);
  ok(
    watched.exam.state === "grading" && fallen.exam.state === "writing" && !fallen.report && !fallen.closed,
    "exam: a failed grading goes back to writing with no report and not closed",
  );

  await set("done=off&speed=1&grade=2500");
  const pending = submit(graded);
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const during = await snapshot(graded);
  ok(during.exam.state === "grading" && !during.report, "exam: grading state while the grade runs");
  ok(refused(await write(graded, "one more"), "session_frozen"), "exam: a message while grading is refused");
  ok(refused(await submit(graded), "grading_in_progress"), "exam: a submit while grading is refused");
  const first = await pending;
  await set("speed=0&grade=off");

  const done = await snapshot(graded);
  ok(first.status === 200 && allCounted(first.body), "exam: the report counts every idea");
  ok(
    done.exam.state === "graded" && done.messages.length === 1 && same(done.report, reportOf(first.body)),
    "exam: the snapshot has the same report at top level",
  );
  ok(refused(await write(graded, "late"), "session_frozen"), "exam: a message after the grade is refused");

  const again = await submit(graded);
  ok(
    again.status === 200 &&
      again.body.already_graded === true &&
      again.body.xp_earned === 0 &&
      again.body.progress.xp_earned === 0 &&
      same(reportOf(again.body), reportOf(first.body)),
    "exam: a second submit replays the report with 0 XP",
  );
  ok((await xpTotal()) === xpBefore + first.body.xp_earned, "exam: XP is paid once");

  const marks = await picker();
  ok(
    Boolean(marks.grades["5"].ibp_x_e_x) && same(marks.grades["4"], picker4),
    "exam: the grade shows under stage 5 and not stage 4",
  );

  await set("done=wrongnumber");
  const noted = await start();
  await write(noted, "So P2 = 206 kPa.");
  const graded1 = await submit(noted);
  const shown = await snapshot(noted);
  const replay = await submit(noted);
  const note = graded1.body.number_note;
  ok(
    typeof note === "string" &&
      note.length > 0 &&
      shown.report.number_note === note &&
      replay.body.already_graded === true &&
      replay.body.number_note === note,
    "exam: done=wrongnumber puts the same number_note in the response, the snapshot report and the replay",
  );
  await set("done=off");
  const bare = await start();
  await write(bare, "u = x, dv = e^x dx.");
  const plain = await submit(bare);
  const plainReport = (await snapshot(bare)).report;
  ok(
    plain.status === 200 && !("number_note" in plain.body) && !("number_note" in plainReport),
    "exam: a report without a note has no number_note key",
  );

  await set("finished=1");
  const born = await start();
  const report = await snapshot(born);
  ok(report.exam.state === "graded" && allCounted(report.report), "exam: a session started finished has a report");
  const replayed = await submit(born);
  ok(replayed.body.already_graded === true && same(reportOf(replayed.body), report.report), "exam: and replays it");
  ok(Boolean((await picker())?.grades["5"].ibp_x_e_x), "exam: and the problem list still loads");

  await fetch(`${mock}/__mock/reset`, { method: "POST" });
}
