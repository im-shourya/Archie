import { effectiveProps, type Graph } from "../graph";
import { explain } from "./explain";
import { monteCarlo } from "./montecarlo";
import { fnv1a, mulberry32 } from "./rng";
import { solve } from "./solve";
import { successFrom } from "./spof";
import type { EdgeMetrics, NodeMetrics, SimResult } from "./types";

/**
 * simulate(graph) → SimResult (docs/09). Deterministic: no clock, no Math.random; the
 * Monte Carlo seed is derived from the graph's simulation-relevant content.
 */

const round = (n: number, places = 3) => Math.round(n * 10 ** places) / 10 ** places;

export function seedFor(graph: Graph): number {
  return fnv1a(
    JSON.stringify({
      n: graph.nodes.map((n) => [n.id, n.kind, n.props, n.status]),
      e: graph.edges,
      w: graph.workload,
      // Added only when set, so existing boards keep their seed.
      ...(graph.downZones?.length ? { z: graph.downZones } : {}),
    }),
  );
}

export function simulate(graph: Graph): SimResult {
  const { model, prop, rel, openBreakers, fallbackRps } = solve(graph);
  const seed = seedFor(graph);

  const nodes: Record<string, NodeMetrics> = {};
  for (const node of graph.nodes) {
    const a = prop.arrivals.get(node.id)!;
    const q = prop.queueing.get(node.id)!;
    const metrics: NodeMetrics = {
      lambdaRead: round(a.read),
      lambdaWrite: round(a.write),
      rho: q.rho,
      meanMs: q.meanMs === null ? null : round(q.meanMs, 2),
      errorRate: q.errorRate,
      status: q.status,
      explanation: explain(model, prop, node.id),
    };
    if (prop.backlog.has(node.id)) metrics.backlogGrowth = round(prop.backlog.get(node.id)!);
    const primary = model.clusterOf.get(node.id);
    if (primary && model.clusters.get(primary)?.promoted === node.id) metrics.promotedFrom = primary;
    nodes[node.id] = metrics;
  }

  const edges: Record<string, EdgeMetrics> = {};
  for (const edge of graph.edges) {
    const load = prop.edgeLoad.get(edge.id)!;
    edges[edge.id] = {
      rps: round(load.read + load.write),
      // Per attempt on the wire, so retries show up as extra failing calls.
      errorRps: round(load.read * rel.attemptFail(edge, "read") + load.write * rel.attemptFail(edge, "write")),
    };
  }

  const total = prop.injected.read + prop.injected.write;
  const successRate = successFrom(graph, prop, rel);

  let bottleneck: SimResult["bottleneck"] = null;
  for (const id of model.order) {
    const m = nodes[id]!;
    const node = model.byId.get(id)!;
    if (node.kind === "client" || node.status === "down" || m.status === "idle") continue;
    if (m.rho >= 0.7 && (!bottleneck || m.rho > bottleneck.rho)) bottleneck = { id, rho: m.rho, explanation: m.explanation };
  }

  const costMonthly = graph.nodes.reduce((sum, n) => {
    const p = effectiveProps(n);
    return sum + p.replicas * p.shards * p.costPerReplica;
  }, 0);

  const latency = monteCarlo(model, prop, mulberry32(seed));

  return {
    nodes,
    edges,
    e2e: { read: latency.read, write: latency.write, successRate, throughput: total * successRate },
    bottleneck,
    costMonthly,
    warnings: model.warnings,
    seed,
    ...(openBreakers > 0 ? { breakers: { open: openBreakers, fallbackRps: round(fallbackRps) } } : {}),
  };
}
