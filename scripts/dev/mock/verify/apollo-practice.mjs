// The practice stages' turn routes (stages 1 to 3), JSON and streamed.

const CODES_WITH_PRACTICE = ["practice_turn_conflict", "practice_finished", "action_not_allowed", "turn_limit_reached"];

export async function verifyPractice({ mock, api, token, ok, json }) {
  console.log(`\n== apollo practice at ${api}`);
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const set = (query) => fetch(`${mock}/__mock/set?${query}`);
  const post = (path, body = {}) => json(`${api}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  const snapshot = async (id) => (await json(`${api}/apollo/sessions/${id}`, { headers })).body;
  const fresh = async () => {
    await fetch(`${mock}/__mock/reset`, { method: "POST" });
    await set("stages=1,2,3,4,5&speed=0");
  };
  const start = async (stage = 1) =>
    (await post("/apollo/sessions", { search_space_id: 101, concept_id: 14, difficulty: "intro", problem_id: "ibp_x_e_x", stage }))
      .body.session_id;
  const turnUrl = (id) => `/apollo/sessions/${id}/practice/turn`;
  const turn = (id, action, rev, message) => post(turnUrl(id), { action, rev, ...(message ? { message } : {}) });
  /** The same turn over SSE: its frames and whether the stream ended with a terminal one. */
  const streamed = async (id, action, rev, message) => {
    const res = await fetch(`${api}${turnUrl(id)}/stream`, {
      method: "POST",
      headers,
      body: JSON.stringify({ action, rev, ...(message ? { message } : {}) }),
    });
    if (!res.headers.get("content-type")?.startsWith("text/event-stream")) {
      return { status: res.status, body: await res.json(), frames: [] };
    }
    let raw = "";
    try {
      const decoder = new TextDecoder();
      for await (const chunk of res.body) raw += decoder.decode(chunk, { stream: true });
    } catch {
      // A dropped connection: the frames read so far are the result.
    }
    const frames = [...raw.matchAll(/^event: (.*)\ndata: (.*)$/gm)].map((m) => ({ event: m[1], data: JSON.parse(m[2]) }));
    return { status: res.status, frames };
  };
  const events = (r) => r.frames.map((f) => f.event);
  const complete = (r) => r.frames.find((f) => f.event === "complete")?.data.payload;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const answer = async (id, message) => turn(id, "answer", (await snapshot(id)).practice.rev, message);

  /** Open, then one right answer, two misses and the finishing answer. */
  const run = async (send) => {
    await fresh();
    const id = await start();
    const bodies = [];
    for (const [action, message] of [["open"], ["answer", "u = x"], ["answer", "du = 1 /wrong"], ["answer", "du = 2 /wrong"], ["answer", "x e^x - e^x + C"]]) {
      bodies.push(await send(id, action, bodies.at(-1)?.practice.rev ?? 0, message));
    }
    return { id, bodies };
  };
  const overJson = await run(async (...args) => (await turn(...args)).body);
  const overSse = await run(async (...args) => complete(await streamed(...args)));
  ok(same(overJson.bodies, overSse.bodies), "practice: JSON and stream give the same payloads");

  const [opened, right, missed, shown, last] = overJson.bodies;
  ok(
    opened.practice.opened && opened.practice.awaiting === "answer" && opened.reply.citations.length === 1 && opened.reply.content.includes(opened.reply.citations[0].label),
    "practice: the opening cites its source",
  );
  ok(right.practice.steps.map((s) => s.status).join() === "own,current", "practice: a right answer moves on");
  ok(missed.practice.steps[1].status === "current" && !missed.reply.content.includes("worked out"), "practice: one miss shows no worked line");
  ok(shown.practice.steps[1].status === "shown" && shown.reply.content.includes("worked out"), "practice: a second miss shows the worked line");
  ok(
    last.practice.finished && last.recap.steps.length === 3 && last.recap.progress.xp_earned === last.recap.xp_earned && !right.recap,
    "practice: only the finishing turn carries the recap",
  );
  const stored = await snapshot(overSse.id);
  ok(
    stored.recap.xp_earned === last.recap.xp_earned && stored.recap.progress.xp_earned === 0 && same(stored.practice, last.practice),
    "practice: the finished snapshot has the recap with a zero-XP progress read",
  );
  const late = await turn(overSse.id, "answer", stored.practice.rev, "again");
  ok(late.body.error_code === "practice_finished" && late.body.practice.finished && late.body.recap.steps.length === 3, "practice: a turn after the finish");

  await fresh();
  const id = await start();
  const order = await streamed(id, "open", 0);
  ok(same(events(order), ["received", "working", "working", "working", "working", "reply", "complete"]), "practice: frame order", events(order).join(" > "));
  const reload = await snapshot(id);
  ok(
    same(reload.practice, complete(order).practice) &&
      reload.messages.at(-1).id === complete(order).reply.id &&
      reload.messages.at(-1).action === "open" &&
      reload.messages.at(-1).citations.length === 1,
    "practice: a reload shows the same state",
  );
  ok((await turn(id, "open", 0)).body.reply.id === complete(order).reply.id, "practice: a second open replays the opening");
  ok((await turn(id, "answer", 0, "x")).body.error_code === "practice_turn_conflict", "practice: a stale rev is refused");
  ok((await turn(id, "hint", reload.practice.rev)).body.error_code === "action_not_allowed", "practice: no hints in Walkthrough");
  for (const [message, expect] of [["4 /half", "part of that"], ["4 /early", "later step"], ["weather? /oos", "stay on this problem"], ["why? /cite", "product rule"]]) {
    const r = await answer(id, message);
    ok(r.body.reply.content.includes(expect) && same(r.body.practice.steps.map((s) => s.status), ["current"]), `practice: ${message}`);
  }

  const statuses = (body) => body.practice.steps.map((s) => s.status).join();
  const act = async (id, action) => turn(id, action, (await snapshot(id)).practice.rev);
  const opened2 = async (stage) => {
    await fresh();
    const id = await start(stage);
    return { id, body: (await turn(id, "open", 0)).body };
  };

  const guided = await opened2(2);
  ok(
    statuses(guided.body) === "current,todo,todo" && guided.body.practice.next_hint === "nudge" && guided.body.practice.can_drop_down,
    "guided: every step is listed and a nudge is offered",
  );
  const nudged = (await act(guided.id, "hint")).body;
  const named = (await act(guided.id, "hint")).body;
  ok(
    nudged.practice.next_hint === "formula" && named.practice.next_hint === null && !named.practice.can_ask_hint &&
      !nudged.reply.content.includes("integration by parts") && named.reply.content.includes("integration by parts"),
    "guided: the hint ladder gives the nudge, then the formula",
  );
  const hinted = (await answer(guided.id, "u = x, because du is simpler")).body;
  ok(statuses(hinted) === "hint,current,todo", "guided: a hinted step counts as hinted");
  const slip = (await answer(guided.id, "du = 2 /wrong")).body;
  ok(slip.practice.next_hint === "formula" && statuses(slip) === "hint,current,todo", "guided: a wrong answer gives the next hint");
  const why = (await answer(guided.id, "du = dx /noreason")).body;
  ok(
    statuses(why) === "hint,current,todo" && why.reply.content.includes("Why") && !why.practice.can_ask_hint,
    "guided: right with no reason is asked why",
  );
  ok(statuses((await answer(guided.id, "because v = e^x")).body) === "hint,hint,current", "guided: the reason closes the step");
  const rows = (await snapshot(guided.id)).messages;
  ok(
    rows.filter((m) => m.role === "student").length === 4 && rows.filter((m) => m.action === "hint").length === 2,
    "guided: a hint stores no student message",
  );

  const coached = await opened2(3);
  ok(
    coached.body.practice.awaiting === "plan" && coached.body.practice.steps.length === 0 && coached.body.practice.hints.limit === 3,
    "coached: the plan is asked first and no step is named",
  );
  const bad = (await answer(coached.id, "guess it /badplan")).body;
  ok(bad.practice.awaiting === "answer" && bad.reply.content.includes("won't"), "coached: a failing plan says so");
  const own = (await answer(coached.id, "u = x since it gets simpler")).body;
  ok(own.practice.steps.map((s) => `${s.index}:${s.status}`).join() === "1:own", "coached: only done steps are listed");
  const off = (await answer(coached.id, "my own way /route")).body;
  ok(off.reply.content.includes("can't check this step on your route"), "coached: an uncheckable route");
  const hint = async () => (await act(coached.id, "hint")).body.practice;
  const first = await hint();
  const second = await hint();
  ok(
    first.next_hint === "formula" && second.next_hint === null && !second.can_ask_hint && second.hints.used === 2,
    "coached: a step has two hint levels",
  );
  await answer(coached.id, "du = dx and v = e^x, by differentiating u");
  const third = await hint();
  ok(third.hints.used === 3 && third.next_hint === "formula" && !third.can_ask_hint, "coached: three hints, then none");
  const finalWhy = (await answer(coached.id, "x e^x - e^x + C /final /noreason")).body;
  ok(!finalWhy.practice.finished, "coached: a bare final answer is asked why");
  const ownRoute = (await answer(coached.id, "because of the product rule")).body;
  ok(
    ownRoute.practice.finished && ownRoute.recap.steps.map((s) => `${s.index}:${s.outcome}`).join() === "1:own,2:hint,3:hint",
    "coached: hinted steps stay hinted when the final answer finishes",
  );
  const short = await opened2(3);
  await answer(short.id, "by parts");
  const byFinal = (await answer(short.id, "x e^x - e^x + C /final")).body;
  ok(
    byFinal.practice.finished && byFinal.recap.steps.map((s) => s.name).join() === "Your own route" && byFinal.recap.xp_earned === 30,
    "coached: finishing by the final answer is one 'Your own route' row",
  );

  const drop = await opened2(3);
  await answer(drop.id, "by parts");
  await answer(drop.id, "u = x since it gets simpler");
  const dropped = (await act(drop.id, "more_help")).body;
  const stored2 = await snapshot(drop.id);
  ok(
    dropped.practice.stage === 2 && dropped.practice.started_stage === 3 && dropped.practice.hints.limit === null &&
      statuses(dropped) === "own,current,todo" && stored2.stage === 2 && same(stored2.practice, dropped.practice),
    "drop: Coached to Guided is recorded in the snapshot",
  );
  const lowest = (await act(drop.id, "more_help")).body;
  ok(
    lowest.practice.stage === 1 && statuses(lowest) === "own,current" && !lowest.practice.can_drop_down,
    "drop: Guided to Walkthrough",
  );
  ok((await act(drop.id, "more_help")).body.error_code === "action_not_allowed", "drop: never below Walkthrough");
  const paid = (await answer(drop.id, "done /finish")).body;
  ok(
    paid.recap.stage === 1 && paid.recap.started_stage === 3 && paid.recap.xp_earned === 10 &&
      (await snapshot(drop.id)).recap.xp_earned === 10,
    "drop: the recap and XP follow the lowest stage",
  );

  const { ERROR_CODES } = await import("../lib/apollo-errors.mjs");
  const stageCodes = ERROR_CODES.slice(ERROR_CODES.indexOf("stages_not_enabled"));
  for (const code of stageCodes) {
    await fresh();
    const s = await start();
    await turn(s, "open", 0);
    const r = await streamed(s, "answer", (await snapshot(s)).practice.rev, `4 /err ${code}`);
    const error = r.frames.at(-1)?.data;
    ok(
      error?.body.error_code === code && (!CODES_WITH_PRACTICE.includes(code) || Boolean(error.body.practice)),
      `practice: /err ${code}`,
      events(r).join(" > "),
    );
  }

  await fresh();
  const kept = await start();
  await turn(kept, "open", 0);
  const down = await answer(kept, "u = x /err tutor_unavailable");
  const after = await snapshot(kept);
  ok(
    down.status === 503 && after.practice.pending?.message_id === down.body.student_message.id && after.practice.rev > 2,
    "practice: a failed turn keeps the message",
  );
  const retried = await turn(kept, "retry", after.practice.rev);
  const students = (await snapshot(kept)).messages.filter((m) => m.role === "student").length;
  ok(retried.status === 200 && students === 1 && retried.body.practice.pending === null, "practice: retry stores no second message");

  for (const [word, frames] of [["/drop", ["received"]], ["/drop-after-reply", ["received", "working", "working", "working", "working", "reply"]]]) {
    await fresh();
    const s = await start();
    await turn(s, "open", 0);
    const r = await streamed(s, "answer", (await snapshot(s)).practice.rev, `u = x ${word}`);
    await new Promise((resolve) => setTimeout(resolve, 200));
    const done = await snapshot(s);
    ok(same(events(r), frames) && done.messages.length === 3 && !done.practice.in_flight, `practice: ${word} still finishes`, events(r).join(" > "));
  }

  await fresh();
  const slow = await start();
  await turn(slow, "open", 0);
  await set("speed=0.1");
  const rev = (await snapshot(slow)).practice.rev;
  const running = turn(slow, "answer", rev, "u = x /slow");
  await new Promise((resolve) => setTimeout(resolve, 500));
  const during = await snapshot(slow);
  ok(during.practice.in_flight && Boolean(during.practice.pending), "practice: a turn in flight shows in the snapshot");
  ok((await turn(slow, "answer", rev, "me too")).body.error_code === "practice_turn_in_progress", "practice: a second send while in flight");
  ok((await running).status === 200, "practice: the slow turn completes");

  await fresh();
  const unready = await start();
  await turn(unready, "open", 0);
  const finish = await answer(unready, "done /finish /notready");
  ok(finish.body.recap.next.ready === false && finish.body.recap.next.not_ready_reason, "practice: a recap whose next stage isn't ready");

  await fetch(`${mock}/__mock/reset`, { method: "POST" });
}
