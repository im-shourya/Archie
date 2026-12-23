"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowCounterClockwise, Cloud, Copy } from "@phosphor-icons/react/dist/ssr";
import type { Graph, Problem, SloCheck } from "@archie/simulator";
import { useBoardStore } from "../store/board.store";
import { SloChecklist } from "./InterviewPanel";
import type { RubricItem, Scorecard as ScorecardData } from "./state";
import styles from "./interview.module.css";
import paper from "./scorecard.module.css";

/**
 * Scorecard (FR-053, docs/design §5.6). Checks are computed by the simulator; the rubric is the
 * AI's judgment with evidence (marked); the overall score is the mean, computed in code.
 */

const DIMENSION_LABEL: Record<RubricItem["dimension"], string> = {
  scalability: "Scalability",
  availability: "Availability",
  "data-modelling": "Data modelling",
  "trade-offs": "Trade-offs",
  communication: "Communication",
};

/** Cards saved before "Not assessed" hold a placeholder 3 on their unsupported rows. */
const scoreOf = (item: RubricItem) => (item.unsupported ? null : item.score);

/** A 1–5 rubric meter (docs/design §5.6). */
function RubricBar({ item, score }: { item: RubricItem; score: number }) {
  return (
    <span
      className={styles.bar}
      role="meter"
      aria-valuemin={1}
      aria-valuemax={5}
      aria-valuenow={score}
      aria-label={`${DIMENSION_LABEL[item.dimension]} ${score} of 5`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={styles.segment} data-filled={n <= score || undefined} />
      ))}
    </span>
  );
}

const penMark = (className: string, d: string) => (
  <svg className={`${className} ${paper.mark}`} viewBox="0 0 20 20" width={18} height={18} aria-hidden>
    <path d={d} />
  </svg>
);

/** Hand-drawn marks for the printed checklist; each row's accessible name carries the state. */
const PEN_MARKS = {
  pass: ({ className }: { className: string }) =>
    penMark(className, "M3 11c2 1 3.5 3 4.5 5C10 10 13 6 18 3"),
  fail: ({ className }: { className: string }) =>
    penMark(className, "M4 4.5c4 3 8 7 12 11.5M16.5 4C12 7.5 8 11.5 4 16.5"),
  na: ({ className }: { className: string }) => penMark(className, "M4 10.5c4-1 8 .5 12-.5"),
};

// Scorecards already stamped, so reopening the tab doesn't replay the landing.
const stamped = new Set<number>();

/** The result, inked. Hidden from screen readers: the SLO count below already says it. */
function Stamp({ at, passed, total }: { at: number; passed: number; total: number }) {
  const [land] = useState(() => !stamped.has(at));
  useEffect(() => void stamped.add(at), [at]);
  return (
    <span className={paper.stamp} data-land={land || undefined} aria-hidden="true">
      {total > 0 && passed === total ? (
        <>
          <b>
            {passed} of {total}
          </b>
          passed
        </>
      ) : (
        <b>Try again</b>
      )}
    </span>
  );
}

export function toMarkdown(
  problem: Problem,
  card: ScorecardData,
  checks: readonly SloCheck[],
): string {
  const lines = [
    `# Scorecard · ${problem.title}`,
    "",
    `**Overall ${card.overall === null ? "not assessed" : `${card.overall.toFixed(1)} / 5`}** · ${checks.filter((c) => c.pass !== false).length} of ${checks.length} SLOs passed`,
    "",
    "## SLO checks (computed by the simulator)",
    ...checks.map(
      (c) => `- ${c.pass === null ? "–" : c.pass ? "✅" : "❌"} ${c.label}: ${c.actual}`,
    ),
    "",
    "## Rubric (AI, with evidence)",
    ...card.rubric.map(
      (r) => {
        const score = scoreOf(r);
        return score === null
          ? `- **${DIMENSION_LABEL[r.dimension]}**: Not assessed`
          : `- **${DIMENSION_LABEL[r.dimension]} ${score}/5**: ${r.evidence}`;
      },
    ),
    "",
    "## Summary",
    card.summary,
  ];
  return lines.join("\n");
}

interface Props {
  graph: Graph;
  problem: Problem;
  /** Saved scorecard, or null while scoring / when the rubric failed. */
  card: ScorecardData | null;
  /** Live checks: shown immediately, even before (or without) the rubric. */
  checks: SloCheck[];
  state: "scoring" | "error" | "done";
  onRetry(): void;
  onResume(): void;
  headingRef?: React.Ref<HTMLHeadingElement>;
}

export function Scorecard({
  graph,
  problem,
  card,
  checks,
  state,
  onRetry,
  onResume,
  headingRef,
}: Props) {
  const notify = useBoardStore((s) => s.notify);
  const setFocus = useBoardStore((s) => s.setFocus);
  const shown = card?.checks ?? checks;
  const passed = shown.filter((c) => c.pass !== false).length;
  const assessed = card?.rubric.filter((r) => scoreOf(r) !== null).length ?? 0;
  // An old card's stored overall counted its placeholders, so it keeps the old wording.
  const counted = card?.rubric.filter((r) => r.score !== null).length ?? 0;
  const label = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;

  return (
    <section className={paper.paper} aria-labelledby="scorecard-title" data-testid="scorecard">
      <header className={paper.head}>
        <h3 id="scorecard-title" ref={headingRef} tabIndex={-1} className={paper.title}>
          Scorecard · {problem.title.replace(/^Design (a |an )?/, "")}
        </h3>
        <div className={paper.result}>
          <span className={paper.overall} data-testid="overall">
            {card?.overall?.toFixed(1) ?? "–"}
            <span className={paper.outOf}> / 5</span>
            {card && card.overall !== null && (
              <svg
                className={paper.circle}
                viewBox="0 0 200 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d="M152 14C118 2 62 3 31 17C4 30-1 62 21 79C47 98 126 101 169 86C198 75 205 44 184 25C166 9 124 4 82 9" />
              </svg>
            )}
          </span>
          {card && <Stamp at={card.at} passed={passed} total={shown.length} />}
        </div>
        <p className={paper.tally}>
          {passed} of {shown.length} SLOs passed
          <br />
          {!card || counted !== assessed
            ? "Average of the rubric scores"
            : assessed === 0
              ? "No area could be assessed"
              : `Average of the ${assessed} assessed area${assessed === 1 ? "" : "s"}`}
        </p>
      </header>

      <SloChecklist checks={shown} pending={false} icons={PEN_MARKS} />

      <section className={paper.rubric} aria-labelledby="rubric-heading">
        <h3 id="rubric-heading" className={styles.heading}>
          <Cloud size={12} weight="bold" aria-hidden className={styles.aiIcon} /> AI · Rubric
        </h3>
        {state === "scoring" && (
          <div className={paper.marking}>
            <p className={styles.thinking}>scoring…</p>
            <span aria-hidden="true" />
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </div>
        )}
        {state === "error" && (
          <p className={paper.error} role="alert">
            Rubric unavailable.{" "}
            <button type="button" className={paper.link} onClick={onRetry}>
              Retry
            </button>
          </p>
        )}
        {card && (
          <ol className={paper.answers}>
            {card.rubric.map((item) => {
              const score = scoreOf(item);
              const mark = score === null ? "none" : score >= 4 ? "strong" : score <= 2 ? "weak" : undefined;
              return (
                <li key={item.dimension} data-mark={mark} data-testid={`rubric-${item.dimension}`}>
                  <div className={paper.answerHead}>
                    <span className={paper.skill}>
                      <span className={paper.name}>
                        {DIMENSION_LABEL[item.dimension]}
                        {mark === "weak" && (
                          <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
                            <path d="M1 5C22 2 40 6 62 4S90 3 99 2M14 7c20-2 42 0 66-2" />
                          </svg>
                        )}
                      </span>
                      {mark === "weak" && <em className={paper.margin}>needs work</em>}
                    </span>
                    {score !== null && (
                      <>
                        <RubricBar item={item} score={score} />
                        <span className={paper.score}>{score}</span>
                      </>
                    )}
                  </div>
                  {score === null ? (
                    <p className={paper.unsupported}>Not assessed</p>
                  ) : (
                    <p className={paper.evidence}>{item.evidence}</p>
                  )}
                  {score !== null && item.nodeIds.length > 0 && (
                    <div className={styles.chips}>
                      {item.nodeIds.map((id) => (
                        <button
                          key={id}
                          type="button"
                          className={styles.chip}
                          onMouseEnter={() => setFocus([id])}
                          onMouseLeave={() => setFocus([])}
                          onFocus={() => setFocus([id])}
                          onBlur={() => setFocus([])}
                        >
                          {label(id)}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {card && (
        <section className={paper.summary} aria-labelledby="summary-heading">
          <h3 id="summary-heading" className={styles.heading}>
            Summary
          </h3>
          <p>{card.summary}</p>
        </section>
      )}

      <div className={paper.actions}>
        {card && (
          <button
            type="button"
            className={styles.secondary}
            onClick={() => {
              void navigator.clipboard
                ?.writeText(toMarkdown(problem, card, shown))
                .then(() => notify("Scorecard copied", false))
                .catch(() => notify("Couldn’t copy the scorecard", false));
            }}
          >
            <Copy size={16} aria-hidden /> Copy as Markdown
          </button>
        )}
        <Link href="/interview" className={styles.secondary}>
          <ArrowCounterClockwise size={16} aria-hidden /> Practice again
        </Link>
        <button type="button" className={paper.link} onClick={onResume}>
          Resume editing
        </button>
      </div>
    </section>
  );
}
