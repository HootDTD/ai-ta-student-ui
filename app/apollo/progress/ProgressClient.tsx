"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import {
  ApolloApiError,
  StudentProgressDetailed,
  getStudentProgressDetailed,
} from "@/lib/apollo/api";
import { bandColorKey, bandLabel, resolveBand } from "@/lib/apollo/bands";
import MathMarkdown from "@/components/MathMarkdown";
import { Meter } from "@/components/ui/Meter";
import ApolloProgressCard from "@/components/apollo/ApolloProgressCard";
import ApolloErrorSurface from "@/components/apollo/ApolloErrorSurface";
import ApolloTopBar from "@/components/apollo/ApolloTopBar";
import { Owl } from "@/components/owl/Owl";

const DATE_FMT = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

export default function ProgressClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const classId = Number(searchParams.get("class"));
  const [data, setData] = useState<StudentProgressDetailed | null>(null);
  const [error, setError] = useState<ApolloApiError | Error | null>(null);

  useEffect(() => {
    if (!classId) return;
    getStudentProgressDetailed(classId)
      .then(setData)
      .catch((e) => setError(e as Error));
  }, [classId]);

  if (!classId) {
    return (
      <div className="apollo-progress-shell">
        <ApolloTopBar />
        <main className="scroller">
          <div className="folio apollo-progress">
            <p className="t-lead">
              Open your progress from the Apollo page so we know which course you&apos;re in.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const detail = data?.detail;
  const isEmpty =
    detail !== undefined &&
    detail.mastery.length === 0 &&
    detail.recent_attempts.length === 0;

  return (
    <div className="apollo-progress-shell">
      <ApolloTopBar
        classId={classId}
        onBack={() => router.push(`/apollo?class=${classId}`)}
        backLabel="Back to Apollo"
        hideProgressLink
      />
      <main className="scroller">
        <div className="folio apollo-progress">
          <h1 className="t-display apollo-progress__title">My progress</h1>
          <ApolloErrorSurface error={error} onDismiss={() => setError(null)} />
          <ApolloProgressCard progress={data} />

          {isEmpty && (
            <div className="apollo-progress__empty">
              <Owl pose="sleep" size="md" />
              <p className="t-lead">
                Nothing here yet — teach Apollo your first problem and your progress
                will show up.
              </p>
            </div>
          )}

          {detail && detail.mastery.length > 0 && (
            <section className="apollo-progress__section">
              <h2 className="t-h2">
                <span className="fwn">Concept </span>mastery
              </h2>
              <ul className="apollo-mastery">
                {detail.mastery.map((m) => {
                  const pct = Math.round(m.mastery_avg * 100);
                  return (
                    <li key={m.concept_id} className="apollo-mastery__row">
                      <span className="apollo-mastery__name">
                        <MathMarkdown kind="authored">{m.display_name}</MathMarkdown>
                      </span>
                      <span className="apollo-mastery__bar">
                        <Meter value={pct} max={100} label={`${m.display_name.replace(/[$\\]/g, "")} mastery`} />
                      </span>
                      <span className="apollo-mastery__pct" aria-hidden="true">{pct}%</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {detail && detail.recent_attempts.length > 0 && (
            <section className="apollo-progress__section">
              <h2 className="t-h2">
                <span className="fwn">Recent </span>attempts
              </h2>
              <div className="prose-table apollo-attempts__scroll" tabIndex={0} role="region" aria-label="Recent attempts">
                <table className="apollo-attempts">
                  <caption className="sr-only">Your recent Apollo attempts</caption>
                  <thead>
                    <tr>
                      <th scope="col">Concept</th>
                      <th scope="col">Difficulty</th>
                      <th scope="col">Result</th>
                      <th scope="col">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.recent_attempts.map((a) => {
                      // Study-prep spec §A.3: attempts show the proficiency band,
                      // never the letter and (2026-08-23 band-only ruling) never
                      // the score. `a.score` is read only by `resolveBand` to
                      // derive a band on an older row. Neither ⇒ "?" as before.
                      const band = resolveBand(a);
                      return (
                        <tr key={a.attempt_id}>
                          <th scope="row" className="apollo-attempts__concept">
                            {a.concept_display_name ? (
                              <MathMarkdown kind="authored">{a.concept_display_name}</MathMarkdown>
                            ) : (
                              "—"
                            )}
                          </th>
                          <td className="apollo-attempts__difficulty">{a.difficulty}</td>
                          <td>
                            {band ? (
                              <span className="chip" data-grade={bandColorKey(band)}>
                                {bandLabel(band)}
                              </span>
                            ) : (
                              "?"
                            )}
                          </td>
                          <td className="apollo-attempts__date">
                            <time dateTime={a.created_at}>
                              {DATE_FMT.format(new Date(a.created_at))}
                            </time>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
