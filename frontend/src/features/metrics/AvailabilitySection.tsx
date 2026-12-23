"use client";

import { useDeferredValue, useMemo } from "react";
import type { Graph } from "@archie/simulator";
import { availability } from "@archie/simulator/availability";
import styles from "./metrics.module.css";

/** "About 99.8%, roughly 88 min down a month", with what the estimate leaves out. */
export function AvailabilitySection({ graph }: { graph: Graph }) {
  const deferred = useDeferredValue(graph);
  const result = useMemo(() => availability(deferred), [deferred]);
  if (!result) return null;
  // Rounded down, so only a true 100% reads as one.
  const percent = Math.floor(result.availability * 100_000) / 1_000;
  const minutes = result.downtimeMinutes;
  const down = minutes < 1 ? "under a minute" : `roughly ${Math.round(minutes)} min`;
  return (
    <section aria-labelledby="m-availability" className={styles.note} data-testid="availability">
      <h3 id="m-availability" className={styles.heading}>
        Availability
      </h3>
      {result.overloaded && <p className={styles.explain}>This board is already overloaded; fix that first.</p>}
      <p className={styles.explain}>
        About <strong>{percent}%</strong>, {down} down a month.
      </p>
      <p className={styles.hint}>
        An estimate. It assumes surviving copies carry the load
        {result.zones === 0 ? " and leaves out zone outages, since no zones are set." : "."}
      </p>
    </section>
  );
}
