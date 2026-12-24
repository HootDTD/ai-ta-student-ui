// Apollo stages: picker, start, snapshot and the Teach Apollo refusals.

export async function verifyStages({ mock, api, token, ok, json }) {
  console.log(`\n== apollo stages at ${api}`);
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const set = (query) => fetch(`${mock}/__mock/set?${query}`);
  const get = (path) => json(`${api}${path}`, { headers });
  const post = (path, body = {}) => json(`${api}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  const problems = () => get("/apollo/problems?search_space_id=101&concept_id=14&difficulty=intro");
  const start = (extra) =>
    post("/apollo/sessions", { search_space_id: 101, concept_id: 14, difficulty: "intro", ...extra });
  const startStage = (stage) => start({ stage, problem_id: "ibp_x_e_x" });
  const snapshot = async (id) => (await get(`/apollo/sessions/${id}`)).body;

  await set("stages=off&speed=0");
  ok((await problems()).body.stages === undefined, "stages off: no picker");
  const plain = await start({ problem_id: "ibp_x_e_x" });
  ok(plain.status === 200 && !("stage" in plain.body), "stages off: start has no echo");
  ok((await startStage(1)).body.error_code === "stages_not_enabled", "stages off: stage 1 is refused");

  await set("stages=4");
  ok(JSON.stringify((await problems()).body.stages?.available) === "[4]", "picker with one stage");
  ok((await startStage(4)).body.stage === 4, "start echoes stage 4");
  ok((await startStage(1)).body.error_code === "stage_not_available", "a stage that is not served is refused");

  await set("stages=1,2,3,4,5");
  const picker = (await problems()).body.stages;
  ok(picker?.available.length === 5 && picker.offered["1"].length > 0, "picker with five stages");
  ok((await start({ stage: 2 })).body.error_code === "problem_required", "a practice start needs a problem");

  const ids = {};
  for (const stage of [1, 2, 3, 5, 4]) {
    const started = await startStage(stage);
    ok(started.status === 200 && started.body.stage === stage, `start echoes stage ${stage}`);
    ids[stage] = started.body.session_id;
    const snap = await snapshot(ids[stage]);
    const view = stage === 4 ? !snap.practice && !snap.exam : stage === 5 ? snap.exam?.state === "writing" : snap.practice?.stage === stage;
    ok(snap.stage === stage && view && (stage === 4 || snap.ask_hoot_available === false), `snapshot for stage ${stage}`);
    if (stage === 2) {
      const after = (await problems()).body.stages;
      ok(after.resume?.session_id === ids[2] && after.started.ibp_x_e_x?.includes(2), "picker offers the open session again");
    }
  }
  ok((await snapshot(ids[1])).closed?.reason_code === "replaced", "closed: replaced");

  const teach = ["chat", "chat/stream", "done", "retry", "next", "restart_problem"];
  for (const route of teach) {
    const r = await post(`/apollo/sessions/${ids[3]}/${route}`, { message: "hi" });
    ok(r.status === 409 && r.body.error_code === "wrong_stage_route", `stage session refuses /${route}`);
    if (route === "done") continue;
    const exam = await post(`/apollo/sessions/${ids[5]}/${route}`, { message: "hi" });
    ok(exam.status === 409 && exam.body.error_code === "wrong_stage_route", `Exam session refuses /${route}`);
  }
  const examDone = await post(`/apollo/sessions/${ids[5]}/done`);
  // The session is ended by now, so the Teach Apollo Done would answer session_frozen.
  ok(!["wrong_stage_route", "session_frozen"].includes(examDone.body.error_code), "done on an Exam session goes to the Exam");

  const live = (await startStage(1)).body.session_id;
  await post(`/apollo/sessions/${live}/end`);
  ok((await snapshot(live)).closed?.reason_code === "ended_by_student", "closed: ended by the student");
  await set("withdrawn=ibp_x_e_x");
  const pulled = await snapshot(live);
  ok(pulled.closed?.reason_code === "problem_withdrawn" && pulled.problem?.id === "ibp_x_e_x", "closed: problem withdrawn");

  await set("withdrawn=off&finished=1");
  // The Exam first: a finished practice attempt would take the problem out of the Exam.
  const report = await snapshot((await startStage(5)).body.session_id);
  ok(report.exam?.state === "graded" && Boolean(report.report?.rubric), "graded Exam snapshot has a report");
  const recap = await snapshot((await startStage(2)).body.session_id);
  ok(recap.practice?.finished === true && Boolean(recap.recap), "finished practice snapshot has a recap");
  ok((await startStage(5)).body.error_code === "problem_already_practiced", "a practised problem is not graded");
  ok(!(await problems()).body.stages.offered["4"].includes("ibp_x_e_x"), "a practised problem leaves the graded lists");

  await fetch(`${mock}/__mock/reset`, { method: "POST" });
}
