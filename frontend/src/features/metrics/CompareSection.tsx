"use client";

import { useDeferredValue, useMemo, useRef } from "react";
import type { Graph } from "@archie/simulator";
import { compareDesigns, type Measure, type MeasureId } from "@archie/simulator/compare";
import { ms, percent, usd } from "@/lib/format";
import { useBoardStore } from "../store/board.store";
import { Delta } from "./Delta";
import styles from "./metrics.module.css";

const ROWS: Record<MeasureId, { label: string; show(value: number | null): string }> = {
  success: { label: "Success", show: (v) => percent(v ?? 0) },
  "p99-read": { label: "Read p99", show: ms },
  "p99-write": { label: "Write p99", show: ms },
  cost: { label: "Cost a month", show: (v) => usd(v ?? 0) },
  spofs: { label: "Single points of failure", show: (v) => String(v ?? 0) },
};

/** Save a design, keep editing, and see what the edits changed. */
export function CompareSection({ graph }: { graph: Graph }) {
  const saved = useBoardStore((s) => s.board?.compareTo);
  const setCompareTo = useBoardStore((s) => s.setCompareTo);
  const heading = useRef<HTMLHeadingElement>(null);
  // Each action replaces its own button, so focus moves to the heading.
  const act = (next: Graph | null) => {
    setCompareTo(next);
    heading.current?.focus();
  };

  return (
    <section aria-labelledby="m-compare" data-testid="compare">
      <h3 id="m-compare" ref={heading} tabIndex={-1} className={styles.heading}>
        Compare
      </h3>
      {saved ? (
        <>
          <Result saved={saved} graph={graph} />
          <div className={styles.picks}>
            <button type="button" className={styles.follow} onClick={() => act(graph)}>
              Save current design instead
            </button>
            <button type="button" className={styles.follow} onClick={() => act(null)}>
              Stop comparing
            </button>
          </div>
        </>
      ) : (
        <>
          <p className={styles.hint}>Save this design, then change it to see what each change does to the results and the cost.</p>
          <button type="button" className={styles.follow} onClick={() => act(graph)}>
            Save this design to compare
          </button>
        </>
      )}
    </section>
  );
}

function verdict(m: Measure): string {
  if (m.verdict === null) return "no traffic";
  const { show } = ROWS[m.id];
  return m.verdict === "same" && show(m.before) !== show(m.now) ? "about the same" : m.verdict;
}

function Result({ saved, graph }: { saved: Graph; graph: Graph }) {
  const deferred = useDeferredValue(graph);
  const result = useMemo(() => compareDesigns(saved, deferred), [saved, deferred]);
  if (result.unchanged) return <p className={styles.hint}>No changes since you saved this design.</p>;
  const parts = [
    ["Added", result.added],
    ["Removed", result.removed],
    ["Changed", result.changed],
  ] as const;
  return (
    <>
      <table className={styles.compare}>
        <caption className={styles.hint}>Saved design → this one, both at the traffic above.</caption>
        <thead className={styles.srOnly}>
          <tr>
            <th scope="col">Measure</th>
            <th scope="col">Saved → now</th>
            <th scope="col">Verdict</th>
          </tr>
        </thead>
        <tbody>
          {result.measures.map((m) => (
            <tr key={m.id} data-testid={`compare-${m.id}`}>
              <th scope="row">{ROWS[m.id].label}</th>
              <td>
                <Delta before={ROWS[m.id].show(m.before)} after={ROWS[m.id].show(m.now)} />
              </td>
              <td data-verdict={m.verdict ?? undefined}>{verdict(m)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className={styles.list}>
        {parts.map(([name, labels]) => labels.length > 0 && <li key={name}>{`${name}: ${labels.join(", ")}`}</li>)}
      </ul>
      <p className={styles.hint}>p99 is sampled at random, so differences that could be chance count as about the same.</p>
    </>
  );
}
