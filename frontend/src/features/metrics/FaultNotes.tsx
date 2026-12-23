"use client";

import { faultSummary, type Graph, type SimResult } from "@archie/simulator";
import { compact, ms, percent } from "@/lib/format";
import styles from "./metrics.module.css";

const HOT = new Set(["hot", "saturated"]);

function Delta({ before, after }: { before: string; after: string }) {
  return (
    <span className={styles.delta}>
      {before} → <strong>{after}</strong>
    </span>
  );
}

/** What injected faults cost, and which circuit breakers are open. */
export function FaultNotes({ graph, sim, baseline }: { graph: Graph; sim: SimResult; baseline: SimResult | null }) {
  const faults = faultSummary(graph);
  const newlyHot = baseline
    ? Object.entries(sim.nodes)
        .filter(([id, m]) => HOT.has(m.status) && !HOT.has(baseline.nodes[id]?.status ?? ""))
        .map(([id]) => graph.nodes.find((n) => n.id === id)?.label ?? id)
    : [];

  return (
    <>
      {baseline && faults.length > 0 && (
        <section aria-labelledby="m-blast" className={styles.note} data-bad="true">
          <h3 id="m-blast" className={styles.heading}>
            Blast radius · {faults.join(", ")}
          </h3>
          <ul className={styles.list}>
            <li>
              Success <Delta before={percent(baseline.e2e.successRate)} after={percent(sim.e2e.successRate)} />
            </li>
            <li>
              Read p99 <Delta before={ms(baseline.e2e.read.p99)} after={ms(sim.e2e.read.p99)} />
            </li>
            {newlyHot.length > 0 && <li>Now hot: {newlyHot.join(", ")}</li>}
          </ul>
        </section>
      )}
      {sim.breakers && (
        <section aria-labelledby="m-breakers" className={styles.note} data-bad="true">
          <h3 id="m-breakers" className={styles.heading}>
            Circuit breakers
          </h3>
          <p className={styles.explain}>
            {sim.breakers.open} open: only 5% of calls get through, to test the dependency.
            {sim.breakers.fallbackRps > 0 && ` The fallback answers ${compact(sim.breakers.fallbackRps)} rps without it.`}
          </p>
          <p className={styles.hint}>Real breakers open and close over time; this shows the open state.</p>
        </section>
      )}
    </>
  );
}
