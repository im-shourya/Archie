import { changedNodeIds, type Graph } from "../graph";
import { SAMPLES } from "./montecarlo";
import { simulate } from "./simulate";
import { spofScan } from "./spof";

export type Verdict = "better" | "worse" | "same";
export type MeasureId = "success" | "p99-read" | "p99-write" | "cost" | "spofs";

export interface Measure {
  id: MeasureId;
  /** Null when no request of that kind finished. */
  before: number | null;
  now: number | null;
  /** Null when there is nothing to compare. */
  verdict: Verdict | null;
}

export interface Comparison {
  /** Nothing that affects the simulation or the names has changed. */
  unchanged: boolean;
  measures: Measure[];
  /** Component labels; removed ones as they were saved. */
  added: string[];
  removed: string[];
  changed: string[];
}

/**
 * How far two p99 values can differ by chance. Measured on the 13 built-in boards by changing only
 * the seed 40 times: 95% of pairs differ by less than about 8% with 10,000 samples, 30% with 1,000
 * and 90% with 200, which 12 / √samples covers.
 */
export const p99Noise = (samples: number) => 12 / Math.sqrt(Math.max(1, samples));

function judge(before: number | null, now: number | null, higherIsBetter: boolean, tolerance: number): Verdict | null {
  if (before === null || now === null) return null;
  if (Math.abs(now - before) <= tolerance) return "same";
  return now > before === higherIsBetter ? "better" : "worse";
}

/** Two designs under the same traffic: the current one's, so a traffic change is never a design change. */
export function compareDesigns(saved: Graph, now: Graph): Comparison {
  const before: Graph = { ...saved, workload: now.workload };
  const a = simulate(before);
  const b = simulate(now);
  const { readRatio } = now.workload;

  const p99 = (id: MeasureId, cls: "read" | "write", share: number): Measure => {
    const x = a.e2e[cls].p99;
    const y = b.e2e[cls].p99;
    return { id, before: x, now: y, verdict: judge(x, y, false, Math.min(x ?? 0, y ?? 0) * p99Noise(SAMPLES * share)) };
  };
  const exact = (id: MeasureId, x: number, y: number, higherIsBetter: boolean, tolerance = 0): Measure => ({
    id,
    before: x,
    now: y,
    verdict: judge(x, y, higherIsBetter, tolerance),
  });

  const savedIds = new Set(saved.nodes.map((n) => n.id));
  const nowIds = new Set(now.nodes.map((n) => n.id));
  const touched = new Set(changedNodeIds(saved, now));
  const added = now.nodes.filter((n) => !savedIds.has(n.id)).map((n) => n.label);
  const removed = saved.nodes.filter((n) => !nowIds.has(n.id)).map((n) => n.label);
  const changed = now.nodes.filter((n) => savedIds.has(n.id) && touched.has(n.id)).map((n) => n.label);
  const zones = (g: Graph) => [...(g.downZones ?? [])].sort().join();

  return {
    unchanged: added.length + removed.length + changed.length === 0 && zones(saved) === zones(now),
    measures: [
      exact("success", a.e2e.successRate, b.e2e.successRate, true, 0.00005),
      p99("p99-read", "read", readRatio),
      p99("p99-write", "write", 1 - readRatio),
      exact("cost", a.costMonthly, b.costMonthly, false, 0.5),
      exact("spofs", spofScan(before).spofs.length, spofScan(now).spofs.length, false),
    ],
    added,
    removed,
    changed,
  };
}
