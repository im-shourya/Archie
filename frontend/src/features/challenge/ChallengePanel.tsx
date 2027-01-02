"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef } from "react";
import type { Graph } from "@archie/simulator";
import { breakingPoint } from "@archie/simulator/breaking";
import {
  buildChallenge,
  CHALLENGE_LIST,
  gradeChallenge,
  isChallengeId,
  CHALLENGES,
  type Challenge,
} from "@archie/simulator/challenges";
import { compact } from "@/lib/format";
import { SloChecklist } from "../interview/InterviewPanel";
import styles from "../interview/interview.module.css";
import { useBoardStore } from "../store/board.store";
import { readChallenge, type ChallengeState } from "./state";

/**
 * "Fix this broken system": the brief, a guess at what fails first, the live checks and hints on
 * request. Everything is computed by the simulator; no AI call.
 */
export function ChallengePanel({ id, graph }: { id: string; graph: Graph }) {
  if (!isChallengeId(id))
    return (
      <p className={styles.brief}>
        This challenge is no longer part of Archie. Your design is safe, and you can keep editing it.
      </p>
    );
  return <Panel challenge={CHALLENGES[id]} graph={graph} />;
}

function Panel({ challenge, graph }: { challenge: Challenge; graph: Graph }) {
  const saved = useBoardStore((s) => s.board?.interview);
  const state = useMemo(() => readChallenge(saved), [saved]);
  const save = (patch: Partial<ChallengeState>) => useBoardStore.getState().setInterview({ ...state, ...patch });

  const deferred = useDeferredValue(graph);
  const checks = useMemo(() => gradeChallenge(deferred, challenge), [deferred, challenge]);
  const pending = deferred !== graph;
  const asking = challenge.predict && state.prediction === null;
  const result = useFocusOnChange<HTMLDivElement>(asking);
  const solved = !asking && !pending && checks.every((c) => c.pass !== false);
  const r = challenge.requirements;
  const next = CHALLENGE_LIST[CHALLENGE_LIST.indexOf(challenge) + 1];

  const answer = (prediction: string) => {
    const { apply, notify } = useBoardStore.getState();
    const raised = apply([{ type: "setWorkload", rps: r.peakRps, readRatio: r.readRatio, peakMultiplier: 1 }], {
      utterance: null,
      source: "inspector",
    });
    if (!raised.ok) return notify(raised.errors[0]?.message ?? "Couldn’t raise the traffic.", false);
    save({ prediction });
  };

  return (
    <div className={styles.panel} data-testid="challenge">
      <section className={styles.problemBody} aria-labelledby="challenge-title">
        <h2 id="challenge-title" className={styles.dialogTitle}>
          {challenge.title}
        </h2>
        <p className={styles.brief}>{challenge.brief}</p>
        <dl className={styles.reqs}>
          <div>
            <dt>Peak</dt>
            <dd>{compact(r.peakRps)} rps</dd>
          </div>
          <div>
            <dt>Reads</dt>
            <dd>{Math.round(r.readRatio * 100)}%</dd>
          </div>
        </dl>
      </section>

      {asking ? (
        <section className={styles.turn} aria-labelledby="predict-title">
          <h3 id="predict-title" className={styles.question}>
            At peak, what fails first?
          </h3>
          <p className={styles.brief}>
            The board shows a quiet hour, at a tenth of peak traffic. Choose a component to raise it to{" "}
            {compact(r.peakRps)} rps.
          </p>
          <div className={styles.answerActions}>
            {graph.nodes
              .filter((n) => n.kind !== "client")
              .map((n) => (
                <button key={n.id} type="button" className={styles.secondary} onClick={() => answer(n.id)}>
                  {n.label}
                </button>
              ))}
          </div>
          <div className={styles.answerActions}>
            <button type="button" className={styles.linkButton} onClick={() => answer("skipped")}>
              Skip and show peak traffic
            </button>
          </div>
        </section>
      ) : (
        <>
          {challenge.predict && (
            <div ref={result} tabIndex={-1}>
              <PredictionResult challenge={challenge} prediction={state.prediction!} />
            </div>
          )}
          <SloChecklist checks={checks} pending={pending} />
        </>
      )}

      {/* Always mounted, so screen readers hear it change. */}
      <div role="status" className={styles.status}>
        {solved && (
          <div className={styles.done} data-testid="solved">
            <strong>Solved</strong> with {state.hints === 0 ? "no hints" : `${state.hints} ${state.hints === 1 ? "hint" : "hints"}`}.
            Every check passes at {compact(r.peakRps)} rps.{" "}
            {next ? (
              <Link href={`/b/new?challenge=${next.id}`}>Next: {next.title}</Link>
            ) : (
              <Link href="/interview">That was the last one. See all challenges</Link>
            )}
          </div>
        )}
      </div>

      {!asking && <Hints challenge={challenge} shown={state.hints} onMore={() => save({ hints: state.hints + 1 })} />}
    </div>
  );
}

/** Focus an element that replaced the button just pressed, but not when it was there from the start. */
function useFocusOnChange<T extends HTMLElement>(value: unknown) {
  const ref = useRef<T>(null);
  const first = useRef(value);
  useEffect(() => {
    if (first.current === value) return;
    first.current = value;
    ref.current?.focus();
  }, [value]);
  return ref;
}

function PredictionResult({ challenge, prediction }: { challenge: Challenge; prediction: string }) {
  const { first, label } = useMemo(() => {
    const start = buildChallenge(challenge);
    return {
      first: breakingPoint(start),
      label: (id: string | null | undefined) => start.nodes.find((n) => n.id === id)?.label ?? "another component",
    };
  }, [challenge]);
  const right = prediction === first?.firstToFail;
  return (
    <section className={styles.turn} data-testid="prediction">
      <p className={styles.question}>
        {prediction === "skipped" ? "" : right ? "You were right. " : `You chose ${label(prediction)}. `}
        {label(first?.firstToFail)} fails first, just above {compact(first?.rps ?? 0)} rps.
      </p>
      <p className={styles.brief}>The board now shows peak traffic. Change the design until every check passes.</p>
    </section>
  );
}

function Hints({ challenge, shown, onMore }: { challenge: Challenge; shown: number; onMore(): void }) {
  const latest = useFocusOnChange<HTMLLIElement>(shown);
  return (
    <section className={styles.problemBody} aria-labelledby="hints-title">
      <h3 id="hints-title" className={styles.heading}>
        Hints
      </h3>
      {shown > 0 && (
        <ol className={styles.transcriptList}>
          {challenge.hints.slice(0, shown).map((hint, i) => (
            <li key={hint} ref={i === shown - 1 ? latest : undefined} tabIndex={-1}>
              {hint}
            </li>
          ))}
        </ol>
      )}
      {shown < challenge.hints.length && (
        <div className={styles.answerActions}>
          <button type="button" className={styles.secondary} onClick={onMore}>
            {shown === 0 ? "Show a hint" : "Show another hint"} ({challenge.hints.length - shown} left)
          </button>
        </div>
      )}
    </section>
  );
}
