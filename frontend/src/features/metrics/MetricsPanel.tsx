"use client";

import dynamic from "next/dynamic";
import { type Graph, type SimResult, type SpofScan } from "@archie/simulator";
import { compact, ms, percent, usd } from "@/lib/format";
import styles from "./metrics.module.css";
import type { WorkloadPatch } from "./WorkloadControls";

const WorkloadControls = dynamic(() => import("./WorkloadControls").then((x) => x.WorkloadControls), { ssr: false });
const RequestTrace = dynamic(() => import("./RequestTrace").then((x) => x.RequestTrace), { ssr: false });
const AvailabilitySection = dynamic(() => import("./AvailabilitySection").then((x) => x.AvailabilitySection), { ssr: false });
const FaultNotes = dynamic(() => import("./FaultNotes").then((x) => x.FaultNotes), { ssr: false });
const CompareSection = dynamic(() => import("./CompareSection").then((x) => x.CompareSection), { ssr: false });
const BreakingPoint = dynamic(() => import("./BreakingPoint").then((x) => x.BreakingPoint), { ssr: false });

interface Props {
  graph: Graph;
  sim: SimResult;
  baseline: SimResult | null;
  scan: SpofScan & { pending: boolean };
  /** Left out on read-only boards, which show the workload as text. */
  onWorkload?: (patch: WorkloadPatch) => void;
}

const TICKS = 50;

/** Success on a linear 0–100% half circle. Rounds down, so only a true 100% fills it. */
function Dial({ rate }: { rate: number }) {
  const filled = Math.floor(rate * TICKS + 1e-9);
  return (
    <svg className={styles.arc} viewBox="0 0 300 156" aria-hidden="true">
      {Array.from({ length: TICKS }, (_, i) => (
        <line
          key={i}
          x1="6"
          x2="38"
          y1="150"
          y2="150"
          transform={`rotate(${(i * 180) / (TICKS - 1)} 150 150)`}
          data-on={i < filled || undefined}
          style={{ transitionDelay: `${i * 6}ms` }}
        />
      ))}
    </svg>
  );
}

function Latency({
  name,
  tile,
  at,
  p99TestId,
}: {
  name: string;
  tile: string | undefined;
  at: SimResult["e2e"]["read"];
  p99TestId?: string;
}) {
  return (
    <div className={tile}>
      <h4>{name}</h4>
      <dl>
        {(["p50", "p95", "p99"] as const).map((p) => (
          <div key={p}>
            <dt>{p}</dt>
            <dd data-testid={p === "p99" ? p99TestId : undefined}>{ms(at[p])}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function MetricsPanel({ graph, sim, baseline, scan, onWorkload }: Props) {
  const { workload } = graph;
  const label = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;

  const bad = sim.e2e.successRate < 0.99;
  const overloaded = sim.bottleneck && sim.nodes[sim.bottleneck.id]?.status === "saturated";

  return (
    <div className={styles.panel} data-testid="metrics">
      <section aria-labelledby="m-workload">
        <h3 id="m-workload" className={styles.heading}>
          Workload
        </h3>
        <p className={styles.workload}>
          {compact(workload.rps)} rps · {Math.round(workload.readRatio * 100)}% reads
          {workload.peakMultiplier !== 1 ? ` · peak ×${workload.peakMultiplier}` : ""}
        </p>
        {onWorkload && <WorkloadControls workload={workload} onWorkload={onWorkload} />}
        <p className={styles.hint}>Change it by voice: “send 20k rps, 80% reads”.</p>
        <BreakingPoint graph={graph} />
      </section>

      <section aria-labelledby="m-results">
        <h3 id="m-results" className={styles.heading}>
          Results
        </h3>
        <div className={styles.dial} data-bad={bad || undefined}>
          <Dial rate={sim.e2e.successRate} />
          <dl className={styles.reading}>
            <dt>Success</dt>
            <dd data-testid="success-rate" data-bad={bad ? "true" : undefined}>
              {percent(sim.e2e.successRate)}
            </dd>
          </dl>
        </div>
        <dl className={styles.totals}>
          <div className={styles.throughput}>
            <dt>Throughput</dt>
            <dd>{compact(sim.e2e.throughput)} rps</dd>
          </div>
          <div className={styles.cost}>
            <dt>Cost</dt>
            <dd>{usd(sim.costMonthly)}/mo</dd>
          </div>
        </dl>
        <div role="group" aria-labelledby="m-latency">
          <p id="m-latency" className={styles.label}>
            Latency<span className={styles.srOnly}>, end to end</span>
          </p>
          <div className={styles.latency}>
            <Latency name="Reads" tile={styles.reads} at={sim.e2e.read} p99TestId="read-p99" />
            <Latency name="Writes" tile={styles.writes} at={sim.e2e.write} />
          </div>
        </div>
      </section>

      {/* Saved with the board, so not on read-only ones. */}
      {onWorkload && <CompareSection graph={graph} />}

      {(baseline || sim.breakers) && <FaultNotes graph={graph} sim={sim} baseline={baseline} />}

      <RequestTrace graph={graph} />

      <AvailabilitySection graph={graph} />

      <section aria-labelledby="m-bottleneck" className={styles.note} data-bad={overloaded || undefined}>
        <h3 id="m-bottleneck" className={styles.heading}>
          Bottleneck
        </h3>
        {sim.bottleneck ? (
          <p className={styles.explain}>
            <strong>{label(sim.bottleneck.id)}</strong> · ρ {sim.bottleneck.rho.toFixed(2)}
            <br />
            {sim.bottleneck.explanation}
          </p>
        ) : (
          <p className={styles.hint}>None: every component has at least 30% headroom.</p>
        )}
      </section>

      <section aria-labelledby="m-spof" className={styles.note}>
        <h3 id="m-spof" className={styles.heading}>
          Single points of failure
        </h3>
        {scan.pending ? (
          <p className={styles.hint}>checking…</p>
        ) : scan.spofs.length > 0 ? (
          <ul className={styles.list} data-testid="spof-list">
            {scan.spofs.map((s) => (
              <li key={s.id}>
                <strong>{label(s.id)}</strong> · success → <span className={styles.num}>{percent(s.successRate)}</span> if one
                instance fails
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.hint}>None: losing any one instance keeps 95% of successful requests.</p>
        )}
      </section>

      {sim.warnings.length > 0 && (
        <section aria-labelledby="m-warnings" className={styles.note}>
          <h3 id="m-warnings" className={styles.heading}>
            Notes
          </h3>
          <ul className={styles.list}>
            {sim.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
