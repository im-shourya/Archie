import { MAX_RPS, type Graph } from "../graph";
import { solve } from "./solve";
import { successRate } from "./spof";

export interface BreakingPoint {
  /** Highest base rps that still meets the target; 0 when even 1 rps fails. */
  rps: number;
  /** The up component dropping the most just past that, if any drops at all. */
  firstToFail: string | null;
}

/**
 * How much traffic the design holds at its current read share and peak. Null when it still holds at
 * the largest workload there is. A binary search of exact success rates, so no sampling.
 */
export function breakingPoint(graph: Graph, target = 0.99): BreakingPoint | null {
  const at = (rps: number): Graph => ({ ...graph, workload: { ...graph.workload, rps } });
  const holds = (rps: number) => successRate(at(rps)) >= target;
  if (holds(MAX_RPS)) return null;
  let lo = 0;
  let hi = MAX_RPS;
  if (holds(1)) lo = 1;
  else hi = 1;
  while (lo > 0 && hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (holds(mid)) lo = mid;
    else hi = mid;
  }
  const { queueing } = solve(at(hi)).prop;
  let firstToFail: string | null = null;
  let worst = 0;
  for (const [id, q] of queueing) {
    if (q.status !== "down" && q.errorRate > worst) [firstToFail, worst] = [id, q.errorRate];
  }
  return { rps: lo, firstToFail };
}
