"use client";

import { useDeferredValue, useMemo } from "react";
import type { Graph } from "@archie/simulator";
import { breakingPoint } from "@archie/simulator/breaking";
import { compact } from "@/lib/format";
import styles from "./metrics.module.css";

/** How far traffic can grow before success falls under 99%. Deferred, so edits paint first. */
export function BreakingPoint({ graph }: { graph: Graph }) {
  const deferred = useDeferredValue(graph);
  const point = useMemo(() => breakingPoint(deferred), [deferred]);
  const first = deferred.nodes.find((n) => n.id === point?.firstToFail)?.label;
  const peak = deferred.workload.peakMultiplier;
  return (
    <p className={styles.hint} data-testid="breaking-point">
      {point === null
        ? "Holds 99% success at any traffic level."
        : point.rps === 0
          ? "Below 99% success even at 1 rps."
          : `Holds 99% success up to ${compact(point.rps)} rps${peak === 1 ? "" : ` (before the ×${peak} peak)`}.`}
      {first ? ` First to fail: ${first}.` : ""}
    </p>
  );
}
