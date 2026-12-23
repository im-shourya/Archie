"use client";

import { useDeferredValue, useMemo, useState } from "react";
import type { Graph, RequestClass } from "@archie/simulator";
import { traceRequest } from "@archie/simulator/trace";
import { ms } from "@/lib/format";
import styles from "./metrics.module.css";

/** One simulated request, step by step: where its time went. */
export function RequestTrace({ graph }: { graph: Graph }) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label="One request" className={styles.note}>
      <button type="button" className={styles.follow} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Follow one request
      </button>
      {open && <Steps graph={graph} />}
    </section>
  );
}

function Steps({ graph }: { graph: Graph }) {
  const [cls, setCls] = useState<RequestClass>("read");
  const [percentile, setPercentile] = useState(0.5);
  const deferred = useDeferredValue(graph);
  const trace = useMemo(() => traceRequest(deferred, cls, percentile), [deferred, cls, percentile]);
  const label = (id: string) => deferred.nodes.find((n) => n.id === id)?.label ?? id;
  const total = trace?.ms || 1;

  return (
    <div className={styles.controls}>
      <div className={styles.picks}>
        <label>
          Request
          <select value={cls} onChange={(e) => setCls(e.target.value as RequestClass)}>
            <option value="read">Read</option>
            <option value="write">Write</option>
          </select>
        </label>
        <label>
          Speed
          <select value={percentile} onChange={(e) => setPercentile(Number(e.target.value))}>
            <option value={0.5}>Typical (p50)</option>
            <option value={0.99}>Slow (p99)</option>
          </select>
        </label>
      </div>
      {trace ? (
        <>
          <p className={styles.hint}>One simulated request: {ms(trace.ms)} in total.</p>
          <ol className={styles.spans} data-testid="trace">
            {trace.spans.map((s, i) => (
              <li key={i}>
                <span style={{ paddingLeft: s.depth * 8 }}>{label(s.id)}{s.failed ? " · failed attempt" : ""}</span>
                <span className={styles.num}>{ms(Math.round(s.ownMs * 10) / 10)}</span>
                <span className={styles.track} aria-hidden="true">
                  <span style={{ marginLeft: `${(s.startMs / total) * 100}%`, width: `${(s.ownMs / total) * 100}%` }} />
                </span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className={styles.hint}>No {cls} request succeeds on this board.</p>
      )}
    </div>
  );
}
