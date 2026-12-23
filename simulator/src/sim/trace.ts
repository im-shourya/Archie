import type { Graph } from "../graph";
import { monteCarlo } from "./montecarlo";
import { mulberry32 } from "./rng";
import { seedFor } from "./simulate";
import { solve } from "./solve";
import type { RequestClass } from "./types";

export interface Span {
  id: string;
  /** Calls are sequential, so each step starts where the previous one ended. */
  startMs: number;
  ownMs: number;
  depth: number;
  /** An attempt that failed or timed out; the next span is the retry, or the caller moving on. */
  failed?: true;
}

export interface Trace {
  ms: number;
  spans: Span[];
}

/**
 * The simulated request sitting at a latency percentile, step by step. Null when no request of the
 * class succeeds. Runs the same seeded sampler twice: once to find it, once to record it.
 */
export function traceRequest(graph: Graph, cls: RequestClass, percentile: number): Trace | null {
  const { model, prop } = solve(graph);
  const seed = seedFor(graph);
  const samples: { index: number; ms: number }[] = [];
  monteCarlo(model, prop, mulberry32(seed), {
    sample: (index, read, ms) => {
      if (ms >= 0 && read === (cls === "read")) samples.push({ index, ms });
    },
  });
  if (samples.length === 0) return null;
  samples.sort((a, b) => a.ms - b.ms);
  const picked = samples[Math.min(samples.length - 1, Math.ceil(percentile * samples.length) - 1)]!;

  const steps: Omit<Span, "startMs">[] = [];
  monteCarlo(model, prop, mulberry32(seed), {
    target: picked.index,
    span: (node, ownMs, depth) => steps.push({ id: graph.nodes[node]!.id, ownMs, depth }),
    mark: () => steps.length,
    abandon: (mark, node, waitedMs, depth) => {
      steps.length = mark;
      steps.push({ id: graph.nodes[node]!.id, ownMs: waitedMs, depth, failed: true });
    },
  });
  let at = 0;
  const spans = steps.map((s) => ({ ...s, startMs: (at += s.ownMs) - s.ownMs }));
  return { ms: picked.ms, spans };
}
